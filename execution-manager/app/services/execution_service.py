"""Execution service for database operations."""
from datetime import datetime, timezone
from typing import Optional, List
from uuid import UUID
import time

from sqlalchemy import select, and_
from sqlalchemy.ext.asyncio import AsyncSession
import httpx

from app.models import Execution
from app.schemas import ExecutionCreate, ExecutionUpdate
from app.sandbox import SandboxManager
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class ExecutionService:
    """Service for execution-related database operations."""

    def __init__(self, db: AsyncSession):
        self.db = db
        self.sandbox_manager = SandboxManager()

    async def create_execution(self, user_id: UUID, execution_data: ExecutionCreate) -> Execution:
        """Create a new execution record."""
        execution = Execution(
            task_id=execution_data.task_id,
            tool_id=execution_data.tool_id,
            user_id=user_id,
            input_params=execution_data.input_params,
            status='pending',
            metadata_=execution_data.metadata or {}
        )
        self.db.add(execution)
        await self.db.flush()
        await self.db.refresh(execution)
        logger.info("Execution created", execution_id=str(execution.id))
        return execution

    async def get_execution(self, execution_id: UUID) -> Optional[Execution]:
        """Get an execution by ID."""
        result = await self.db.execute(select(Execution).where(Execution.id == execution_id))
        return result.scalar_one_or_none()

    async def get_executions(
        self,
        user_id: Optional[UUID] = None,
        task_id: Optional[UUID] = None,
        status: Optional[str] = None,
        skip: int = 0,
        limit: int = 100
    ) -> List[Execution]:
        """Get executions with optional filters."""
        query = select(Execution)
        conditions = []
        
        if user_id:
            conditions.append(Execution.user_id == user_id)
        if task_id:
            conditions.append(Execution.task_id == task_id)
        if status:
            conditions.append(Execution.status == status)
        
        if conditions:
            query = query.where(and_(*conditions))
        
        query = query.order_by(Execution.created_at.desc()).offset(skip).limit(limit)
        result = await self.db.execute(query)
        return result.scalars().all()

    async def update_execution(self, execution: Execution, update_data: ExecutionUpdate) -> Execution:
        """Update an execution."""
        data = update_data.model_dump(exclude_unset=True)
        for field, value in data.items():
            if field == 'metadata':
                setattr(execution, 'metadata_', value)
            else:
                setattr(execution, field, value)
        await self.db.flush()
        await self.db.refresh(execution)
        return execution

    async def get_tool_info(self, tool_name: str) -> Optional[dict]:
        """Get tool information from tool registry."""
        try:
            async with httpx.AsyncClient() as client:
                response = await client.get(
                    f"{settings.TOOL_REGISTRY_URL}/api/v1/tools/name/{tool_name}",
                    timeout=10.0
                )
                if response.status_code == 200:
                    return response.json()
        except Exception as e:
            logger.error("Failed to get tool info", tool_name=tool_name, error=str(e))
        return None

    async def execute_tool(
        self,
        execution: Execution,
        tool_info: dict,
        parameters: dict
    ) -> Execution:
        """Execute a tool in a sandbox."""
        execution.status = 'running'
        execution.started_at = datetime.now(timezone.utc)
        await self.db.flush()
        
        start_time = time.time()
        
        try:
            impl_type = tool_info.get("implementation_type")
            impl_config = tool_info.get("implementation_config", {})
            
            if impl_type == "docker":
                result = await self._execute_docker_tool(impl_config, parameters)
            elif impl_type == "api":
                result = await self._execute_api_tool(impl_config, parameters)
            elif impl_type == "script":
                result = await self._execute_script_tool(impl_config, parameters)
            elif impl_type == "builtin":
                result = await self._execute_builtin_tool(impl_config, parameters)
            else:
                raise ValueError(f"Unsupported implementation type: {impl_type}")
            
            execution.output_result = result
            execution.status = 'completed'
            
        except Exception as e:
            import traceback
            execution.error_message = str(e)
            execution.error_traceback = traceback.format_exc()
            execution.status = 'failed'
            logger.error("Execution failed", execution_id=str(execution.id), error=str(e))
        
        execution.completed_at = datetime.now(timezone.utc)
        execution.execution_time_ms = int((time.time() - start_time) * 1000)
        
        await self.db.flush()
        await self.db.refresh(execution)
        
        return execution

    async def _execute_docker_tool(self, config: dict, parameters: dict) -> dict:
        """Execute a Docker-based tool."""
        import json
        
        image = config.get("image")
        command = config.get("command", [])
        env = config.get("environment", {})
        
        # Add parameters to environment
        env["TOOL_PARAMS"] = json.dumps(parameters)
        
        container_id = await self.sandbox_manager.create_sandbox(
            image=image,
            command=command,
            environment=env,
            network_mode=config.get("network_mode", "none")
        )
        
        stdout, stderr, exit_code = await self.sandbox_manager.run_in_sandbox(
            container_id,
            timeout=config.get("timeout", settings.EXECUTION_TIMEOUT)
        )
        
        if exit_code != 0:
            raise RuntimeError(f"Tool execution failed: {stderr}")
        
        try:
            return json.loads(stdout)
        except json.JSONDecodeError:
            return {"output": stdout}

    async def _execute_api_tool(self, config: dict, parameters: dict) -> dict:
        """Execute an API-based tool."""
        url = config.get("url")
        method = config.get("method", "POST").upper()
        headers = config.get("headers", {})
        
        async with httpx.AsyncClient() as client:
            if method == "GET":
                response = await client.get(url, params=parameters, headers=headers, timeout=60.0)
            elif method == "POST":
                response = await client.post(url, json=parameters, headers=headers, timeout=60.0)
            else:
                raise ValueError(f"Unsupported HTTP method: {method}")
            
            response.raise_for_status()
            return response.json()

    async def _execute_script_tool(self, config: dict, parameters: dict) -> dict:
        """Execute a script-based tool."""
        import json
        
        script_path = config.get("script_path")
        interpreter = config.get("interpreter", "python")
        
        container_id = await self.sandbox_manager.create_sandbox(
            image=f"python:3.11-slim",
            command=[interpreter, script_path],
            environment={"TOOL_PARAMS": json.dumps(parameters)},
            network_mode="none"
        )
        
        stdout, stderr, exit_code = await self.sandbox_manager.run_in_sandbox(container_id)
        
        if exit_code != 0:
            raise RuntimeError(f"Script execution failed: {stderr}")
        
        try:
            return json.loads(stdout)
        except json.JSONDecodeError:
            return {"output": stdout}

    async def _execute_builtin_tool(self, config: dict, parameters: dict) -> dict:
        """Execute a built-in tool."""
        tool_function = config.get("function")
        
        builtin_tools = {
            "echo": lambda params: {"echo": params},
            "calculate": self._builtin_calculate,
        }
        
        if tool_function not in builtin_tools:
            raise ValueError(f"Unknown builtin tool: {tool_function}")
        
        return builtin_tools[tool_function](parameters)

    def _builtin_calculate(self, params: dict) -> dict:
        """Built-in calculator tool."""
        expression = params.get("expression", "")
        allowed = set("0123456789+-*/().% ")
        if not all(c in allowed for c in expression):
            raise ValueError("Invalid characters in expression")
        try:
            result = eval(expression)
            return {"result": result}
        except Exception as e:
            return {"error": str(e)}

    async def cancel_execution(self, execution: Execution) -> Execution:
        """Cancel a running execution."""
        if execution.status not in ['pending', 'running']:
            raise ValueError(f"Cannot cancel execution in status: {execution.status}")
        
        if execution.sandbox_id:
            await self.sandbox_manager.cleanup_sandbox(execution.sandbox_id)
        
        execution.status = 'cancelled'
        execution.completed_at = datetime.now(timezone.utc)
        await self.db.flush()
        await self.db.refresh(execution)
        
        logger.info("Execution cancelled", execution_id=str(execution.id))
        return execution

    async def create_audit_log(
        self,
        user_id: UUID,
        execution_id: UUID,
        action: str,
        details: dict = None
    ):
        """Create an audit log entry for execution."""
        from sqlalchemy import text
        await self.db.execute(
            text("""
                INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details)
                VALUES (:user_id, :action, 'execution', :resource_id, :details)
            """),
            {
                "user_id": str(user_id),
                "action": action,
                "resource_id": str(execution_id),
                "details": details or {}
            }
        )
        await self.db.flush()
