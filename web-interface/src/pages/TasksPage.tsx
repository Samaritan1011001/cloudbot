import React, { useState, useEffect } from 'react';
import { Box, Paper, Typography, Grid, Card, CardContent, LinearProgress, Chip, IconButton, Menu, MenuItem } from '@mui/material';
import { MoreVert, Refresh } from '@mui/icons-material';
import { taskApi } from '../services/api';
import { Task } from '../types';

const statusColors: Record<string, 'default' | 'primary' | 'secondary' | 'success' | 'error' | 'warning'> = {
  pending: 'default',
  running: 'primary',
  completed: 'success',
  failed: 'error',
  cancelled: 'warning',
};

export const TasksPage: React.FC = () => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [anchorEl, setAnchorEl] = useState<{ [key: string]: HTMLElement | null }>({});

  useEffect(() => {
    loadTasks();
  }, []);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const response = await taskApi.getTasks();
      setTasks(response.data);
    } catch (error) {
      console.error('Failed to load tasks:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleMenuOpen = (taskId: string, event: React.MouseEvent<HTMLElement>) => {
    setAnchorEl({ ...anchorEl, [taskId]: event.currentTarget });
  };

  const handleMenuClose = (taskId: string) => {
    setAnchorEl({ ...anchorEl, [taskId]: null });
  };

  const handleCancelTask = async (taskId: string) => {
    handleMenuClose(taskId);
    try {
      await taskApi.updateTask(taskId, { status: 'cancelled' });
      loadTasks();
    } catch (error) {
      console.error('Failed to cancel task:', error);
    }
  };

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h4">Tasks</Typography>
        <IconButton onClick={loadTasks}><Refresh /></IconButton>
      </Box>

      {loading && <LinearProgress sx={{ mb: 2 }} />}

      <Grid container spacing={3}>
        {tasks.map((task) => (
          <Grid item xs={12} md={6} lg={4} key={task.id}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
                  <Box sx={{ flex: 1 }}>
                    <Typography variant="h6" noWrap>{task.title}</Typography>
                    <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                      {task.description || 'No description'}
                    </Typography>
                  </Box>
                  <IconButton size="small" onClick={(e) => handleMenuOpen(task.id, e)}>
                    <MoreVert />
                  </IconButton>
                  <Menu
                    anchorEl={anchorEl[task.id]}
                    open={Boolean(anchorEl[task.id])}
                    onClose={() => handleMenuClose(task.id)}
                  >
                    <MenuItem onClick={() => handleCancelTask(task.id)} disabled={task.status !== 'running' && task.status !== 'pending'}>
                      Cancel
                    </MenuItem>
                    <MenuItem>View Details</MenuItem>
                  </Menu>
                </Box>
                <Box sx={{ mb: 2 }}>
                  <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 0.5 }}>
                    <Chip label={task.status} color={statusColors[task.status] || 'default'} size="small" />
                    <Typography variant="body2">{Math.round(task.progress * 100)}%</Typography>
                  </Box>
                  <LinearProgress variant="determinate" value={task.progress * 100} />
                </Box>
                <Typography variant="caption" color="textSecondary">
                  Created: {new Date(task.created_at).toLocaleString()}
                </Typography>
                {task.error_message && (
                  <Typography variant="body2" color="error" sx={{ mt: 1 }}>
                    Error: {task.error_message}
                  </Typography>
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {tasks.length === 0 && !loading && (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="textSecondary">No tasks found</Typography>
        </Paper>
      )}
    </Box>
  );
};
