"""Docker sandbox manager for secure execution."""
import asyncio
from typing import Dict, Any, Optional
from datetime import datetime, timezone
import aiodocker
import json
from app.core.config import settings
from app.core.logging import get_logger

logger = get_logger(__name__)


class SandboxManager:
    """Manages Docker-based sandbox environments for tool execution."""

    def __init__(self):
        self.docker = None
        self._active_containers = {}

    async def _get_docker(self):
        if self.docker is None:
            self.docker = aiodocker.Docker()
        return self.docker

    async def create_sandbox(
        self,
        image: str,
        command: list,
        environment: Dict[str, str] = None,
        working_dir: str = "/workspace",
        network_mode: str = None
    ) -> str:
        """Create a new sandbox container."""
        docker = await self._get_docker()
        
        config = {
            "Image": image,
            "Cmd": command,
            "WorkingDir": working_dir,
            "Env": [f"{k}={v}" for k, v in (environment or {}).items()],
            "HostConfig": {
                "Memory": self._parse_memory_limit(settings.MEMORY_LIMIT),
                "CpuPeriod": 100000,
                "CpuQuota": int(100000 * settings.CPU_LIMIT),
                "NetworkMode": network_mode or settings.SANDBOX_NETWORK,
                "AutoRemove": False,
                "ReadonlyRootfs": False,
                "SecurityOpt": ["no-new-privileges"],
                "CapDrop": ["ALL"],
            },
            "NetworkDisabled": network_mode == "none",
        }
        
        try:
            container = await docker.containers.create(config=config)
            container_id = container.id
            self._active_containers[container_id] = container
            logger.info("Sandbox created", container_id=container_id, image=image)
            return container_id
        except Exception as e:
            logger.error("Failed to create sandbox", error=str(e), image=image)
            raise

    async def run_in_sandbox(
        self,
        container_id: str,
        timeout: int = None
    ) -> tuple[str, str, int]:
        """Run the sandbox and capture output."""
        docker = await self._get_docker()
        container = self._active_containers.get(container_id)
        
        if not container:
            container = await docker.containers.get(container_id)
        
        timeout = timeout or settings.EXECUTION_TIMEOUT
        
        try:
            await container.start()
            
            try:
                await asyncio.wait_for(container.wait(), timeout=timeout)
            except asyncio.TimeoutError:
                await container.kill()
                logger.warning("Sandbox execution timeout", container_id=container_id)
                return "", "Execution timed out", 124
            
            logs = await container.log(stdout=True, stderr=True)
            stdout = "".join([l for l in logs])
            
            info = await container.show()
            exit_code = info["State"]["ExitCode"]
            
            stderr = ""
            if exit_code != 0:
                stderr = stdout
                stdout = ""
            
            return stdout, stderr, exit_code
        except Exception as e:
            logger.error("Sandbox execution error", container_id=container_id, error=str(e))
            return "", str(e), 1
        finally:
            await self.cleanup_sandbox(container_id)

    async def cleanup_sandbox(self, container_id: str):
        """Clean up a sandbox container."""
        docker = await self._get_docker()
        
        try:
            container = self._active_containers.pop(container_id, None)
            if not container:
                container = await docker.containers.get(container_id)
            
            try:
                await container.kill()
            except Exception:
                pass
            
            await container.delete(force=True)
            logger.info("Sandbox cleaned up", container_id=container_id)
        except Exception as e:
            logger.error("Failed to cleanup sandbox", container_id=container_id, error=str(e))

    async def get_resource_usage(self, container_id: str) -> Dict[str, Any]:
        """Get resource usage statistics for a container."""
        docker = await self._get_docker()
        
        try:
            container = await docker.containers.get(container_id)
            stats = await container.stats(stream=False)
            
            return {
                "cpu_percent": self._calculate_cpu_percent(stats),
                "memory_usage": stats.get("memory_stats", {}).get("usage", 0),
                "memory_limit": stats.get("memory_stats", {}).get("limit", 0),
                "network_rx": stats.get("networks", {}).get("eth0", {}).get("rx_bytes", 0),
                "network_tx": stats.get("networks", {}).get("eth0", {}).get("tx_bytes", 0),
            }
        except Exception as e:
            logger.error("Failed to get resource usage", container_id=container_id, error=str(e))
            return {}

    def _parse_memory_limit(self, limit: str) -> int:
        """Parse memory limit string to bytes."""
        units = {"b": 1, "k": 1024, "m": 1024**2, "g": 1024**3}
        limit = limit.lower().strip()
        if limit[-1] in units:
            return int(float(limit[:-1]) * units[limit[-1]])
        return int(limit)

    def _calculate_cpu_percent(self, stats: dict) -> float:
        """Calculate CPU percentage from stats."""
        try:
            cpu_delta = stats["cpu_stats"]["cpu_usage"]["total_usage"] - \
                       stats["precpu_stats"]["cpu_usage"]["total_usage"]
            system_delta = stats["cpu_stats"]["system_cpu_usage"] - \
                          stats["precpu_stats"]["system_cpu_usage"]
            if system_delta > 0 and cpu_delta > 0:
                return (cpu_delta / system_delta) * 100.0
        except (KeyError, TypeError):
            pass
        return 0.0

    async def close(self):
        """Close Docker connection."""
        if self.docker:
            await self.docker.close()
            self.docker = None
