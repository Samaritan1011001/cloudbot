"""Task management endpoints."""
from typing import List, Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status, Query

from app.schemas import TaskCreate, TaskUpdate, TaskResponse
from app.services import SessionService, LLMService, TaskDecomposer
from app.api.deps import get_session_service, get_llm_service, get_current_user_id
from app.core.logging import get_logger

router = APIRouter()
logger = get_logger(__name__)


@router.post("", response_model=TaskResponse, status_code=status.HTTP_201_CREATED)
async def create_task(
    task_data: TaskCreate,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Create a new task."""
    # If session_id is provided, verify it belongs to user
    if task_data.session_id:
        session = await session_service.get_session(task_data.session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found"
            )
    
    task = await session_service.create_task(task_data)
    logger.info("Task created", task_id=str(task.id))
    
    return TaskResponse(
        id=task.id,
        session_id=task.session_id,
        parent_task_id=task.parent_task_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        progress=task.progress,
        result=task.result,
        error_message=task.error_message,
        created_at=task.created_at,
        started_at=task.started_at,
        completed_at=task.completed_at,
        metadata=task.metadata_
    )


@router.get("", response_model=List[TaskResponse])
async def list_tasks(
    session_id: Optional[UUID] = None,
    status: Optional[str] = None,
    skip: int = Query(0, ge=0),
    limit: int = Query(100, ge=1, le=500),
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """List tasks with optional filters."""
    # If session_id is provided, verify it belongs to user
    if session_id:
        session = await session_service.get_session(session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Session not found"
            )
    
    tasks = await session_service.get_tasks(
        session_id=session_id,
        status=status,
        skip=skip,
        limit=limit
    )
    
    return [
        TaskResponse(
            id=t.id,
            session_id=t.session_id,
            parent_task_id=t.parent_task_id,
            title=t.title,
            description=t.description,
            status=t.status,
            priority=t.priority,
            progress=t.progress,
            result=t.result,
            error_message=t.error_message,
            created_at=t.created_at,
            started_at=t.started_at,
            completed_at=t.completed_at,
            metadata=t.metadata_
        )
        for t in tasks
    ]


@router.get("/{task_id}", response_model=TaskResponse)
async def get_task(
    task_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Get a specific task."""
    task = await session_service.get_task(task_id)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    
    # Verify task belongs to user's session
    if task.session_id:
        session = await session_service.get_session(task.session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Task not found"
            )
    
    return TaskResponse(
        id=task.id,
        session_id=task.session_id,
        parent_task_id=task.parent_task_id,
        title=task.title,
        description=task.description,
        status=task.status,
        priority=task.priority,
        progress=task.progress,
        result=task.result,
        error_message=task.error_message,
        created_at=task.created_at,
        started_at=task.started_at,
        completed_at=task.completed_at,
        metadata=task.metadata_
    )


@router.put("/{task_id}", response_model=TaskResponse)
async def update_task(
    task_id: UUID,
    task_data: TaskUpdate,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Update a task."""
    task = await session_service.get_task(task_id)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    
    # Verify task belongs to user's session
    if task.session_id:
        session = await session_service.get_session(task.session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Task not found"
            )
    
    updated_task = await session_service.update_task(task, task_data)
    logger.info("Task updated", task_id=str(task_id))
    
    return TaskResponse(
        id=updated_task.id,
        session_id=updated_task.session_id,
        parent_task_id=updated_task.parent_task_id,
        title=updated_task.title,
        description=updated_task.description,
        status=updated_task.status,
        priority=updated_task.priority,
        progress=updated_task.progress,
        result=updated_task.result,
        error_message=updated_task.error_message,
        created_at=updated_task.created_at,
        started_at=updated_task.started_at,
        completed_at=updated_task.completed_at,
        metadata=updated_task.metadata_
    )


@router.delete("/{task_id}")
async def delete_task(
    task_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service)
):
    """Delete a task."""
    task = await session_service.get_task(task_id)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    
    # Verify task belongs to user's session
    if task.session_id:
        session = await session_service.get_session(task.session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Task not found"
            )
    
    await session_service.delete_task(task)
    logger.info("Task deleted", task_id=str(task_id))
    
    return {"message": "Task deleted"}


@router.post("/{task_id}/decompose", response_model=List[TaskResponse])
async def decompose_task(
    task_id: UUID,
    user_id: UUID = Depends(get_current_user_id),
    session_service: SessionService = Depends(get_session_service),
    llm_service: LLMService = Depends(get_llm_service)
):
    """Decompose a task into subtasks using AI."""
    task = await session_service.get_task(task_id)
    if not task:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Task not found"
        )
    
    # Verify task belongs to user's session
    if task.session_id:
        session = await session_service.get_session(task.session_id, user_id)
        if not session:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Task not found"
            )
    
    # Decompose the task
    decomposer = TaskDecomposer(llm_service)
    subtasks_data = await decomposer.decompose_task(
        f"{task.title}: {task.description}" if task.description else task.title
    )
    
    # Create subtasks
    created_subtasks = []
    for subtask_data in subtasks_data:
        subtask = await session_service.create_task(TaskCreate(
            session_id=task.session_id,
            parent_task_id=task.id,
            title=subtask_data.get("title", "Subtask"),
            description=subtask_data.get("description"),
            priority=subtask_data.get("priority", task.priority)
        ))
        created_subtasks.append(TaskResponse(
            id=subtask.id,
            session_id=subtask.session_id,
            parent_task_id=subtask.parent_task_id,
            title=subtask.title,
            description=subtask.description,
            status=subtask.status,
            priority=subtask.priority,
            progress=subtask.progress,
            result=subtask.result,
            error_message=subtask.error_message,
            created_at=subtask.created_at,
            started_at=subtask.started_at,
            completed_at=subtask.completed_at,
            metadata=subtask.metadata_
        ))
    
    logger.info("Task decomposed", task_id=str(task_id), subtask_count=len(created_subtasks))
    
    return created_subtasks
