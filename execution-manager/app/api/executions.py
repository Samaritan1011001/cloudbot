"""Execution management endpoints."""
from typing import List, Optional
from uuid import UUID
from fastapi import APIRouter, Depends, HTTPException, status, Query, BackgroundTasks
from app.schemas import ExecutionCreate, ExecutionResponse, ExecutionSubmit
from app.services import ExecutionService
from app.api.deps import get_execution_service, get_current_user_id
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("/submit", response_model=ExecutionResponse, status_code=status.HTTP_202_ACCEPTED)
async def submit_execution(
    submission: ExecutionSubmit,
    background_tasks: BackgroundTasks,
    user_id: UUID = Depends(get_current_user_id),
    execution_service: ExecutionService = Depends(get_execution_service)
):
    """Submit a tool for execution."""
    # Get tool information
    tool_info = await execution_service.get_tool_info(submission.tool_name)
    if not tool_info:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tool not found")
    
    if not tool_info.get("is_enabled"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Tool is disabled")
    
    # Create execution record
    execution = await execution_service.create_execution(
        user_id,
        ExecutionCreate(
            tool_id=UUID(tool_info["id"]),
            task_id=submission.task_id,
            input_params=submission.parameters
        )
    )
    
    if submission.async_execution:
        background_tasks.add_task(
            execution_service.execute_tool,
            execution,
            tool_info,
            submission.parameters
        )
    else:
        execution = await execution_service.execute_tool(execution, tool_info, submission.parameters)
    
    await execution_service.create_audit_log(
        user_id, execution.id, "execution.submit",
        {"tool_name": submission.tool_name, "async": submission.async_execution}
    )
    
    return ExecutionResponse(
        id=execution.id, task_id=execution.task_id, tool_id=execution.tool_id,
        user_id=execution.user_id, status=execution.status, input_params=execution.input_params,
        output_result=execution.output_result, error_message=execution.error_message,
        started_at=execution.started_at, completed_at=execution.completed_at,
        execution_time_ms=execution.execution_time_ms, resource_usage=execution.resource_usage,
        sandbox_id=execution.sandbox_id, created_at=execution.created_at, metadata=execution.metadata_
    )


@router.get("", response_model=List[ExecutionResponse])
async def list_executions(
    task_id: Optional[UUID] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    user_id: UUID = Depends(get_current_user_id),
    execution_service: ExecutionService = Depends(get_execution_service)
):
    """List executions for the current user."""
    executions = await execution_service.get_executions(
        user_id=user_id, task_id=task_id, status=status, skip=skip, limit=limit
    )
    return [
        ExecutionResponse(
            id=e.id, task_id=e.task_id, tool_id=e.tool_id, user_id=e.user_id,
            status=e.status, input_params=e.input_params, output_result=e.output_result,
            error_message=e.error_message, started_at=e.started_at, completed_at=e.completed_at,
            execution_time_ms=e.execution_time_ms, resource_usage=e.resource_usage,
            sandbox_id=e.sandbox_id, created_at=e.created_at, metadata=e.metadata_
        ) for e in executions
    ]


@router.get("/{execution_id}", response_model=ExecutionResponse)
async def get_execution(
    execution_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    execution_service: ExecutionService = Depends(get_execution_service)
):
    """Get a specific execution."""
    execution = await execution_service.get_execution(execution_id)
    if not execution:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution not found")
    if execution.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    
    return ExecutionResponse(
        id=execution.id, task_id=execution.task_id, tool_id=execution.tool_id,
        user_id=execution.user_id, status=execution.status, input_params=execution.input_params,
        output_result=execution.output_result, error_message=execution.error_message,
        started_at=execution.started_at, completed_at=execution.completed_at,
        execution_time_ms=execution.execution_time_ms, resource_usage=execution.resource_usage,
        sandbox_id=execution.sandbox_id, created_at=execution.created_at, metadata=execution.metadata_
    )


@router.post("/{execution_id}/cancel")
async def cancel_execution(
    execution_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    execution_service: ExecutionService = Depends(get_execution_service)
):
    """Cancel a running execution."""
    execution = await execution_service.get_execution(execution_id)
    if not execution:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Execution not found")
    if execution.user_id != user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized")
    
    try:
        await execution_service.cancel_execution(execution)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))
    
    await execution_service.create_audit_log(user_id, execution_id, "execution.cancel")
    
    return {"message": "Execution cancelled"}
