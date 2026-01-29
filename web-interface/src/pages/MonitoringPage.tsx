import React from 'react';
import { Box, Paper, Typography, Grid, Card, CardContent, LinearProgress } from '@mui/material';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, AreaChart, Area } from 'recharts';

const mockData = [
  { time: '00:00', requests: 120, cpu: 45, memory: 62 },
  { time: '04:00', requests: 80, cpu: 32, memory: 58 },
  { time: '08:00', requests: 250, cpu: 68, memory: 71 },
  { time: '12:00', requests: 420, cpu: 82, memory: 78 },
  { time: '16:00', requests: 380, cpu: 75, memory: 74 },
  { time: '20:00', requests: 220, cpu: 55, memory: 66 },
];

const MetricCard: React.FC<{ title: string; value: string | number; subtitle?: string; progress?: number }> = 
  ({ title, value, subtitle, progress }) => (
  <Card>
    <CardContent>
      <Typography color="textSecondary" gutterBottom>{title}</Typography>
      <Typography variant="h4">{value}</Typography>
      {subtitle && <Typography variant="body2" color="textSecondary">{subtitle}</Typography>}
      {progress !== undefined && <LinearProgress variant="determinate" value={progress} sx={{ mt: 1 }} />}
    </CardContent>
  </Card>
);

export const MonitoringPage: React.FC = () => {
  return (
    <Box>
      <Typography variant="h4" sx={{ mb: 3 }}>System Monitoring</Typography>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Total Sessions" value="1,234" subtitle="+12% from last week" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Active Users" value="89" subtitle="Online now" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Tasks Completed" value="5,678" subtitle="Today" />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Avg Response Time" value="1.2s" subtitle="-8% from yesterday" />
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="CPU Usage" value="68%" progress={68} />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Memory Usage" value="74%" progress={74} />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Disk Usage" value="45%" progress={45} />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <MetricCard title="Network I/O" value="125 MB/s" />
        </Grid>
      </Grid>

      <Grid container spacing={3}>
        <Grid item xs={12} lg={8}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Request Volume</Typography>
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={mockData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="requests" stroke="#1976d2" fill="#1976d2" fillOpacity={0.3} />
              </AreaChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>
        <Grid item xs={12} lg={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="h6" sx={{ mb: 2 }}>Resource Usage</Typography>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={mockData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="time" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="cpu" stroke="#ff9800" name="CPU %" />
                <Line type="monotone" dataKey="memory" stroke="#4caf50" name="Memory %" />
              </LineChart>
            </ResponsiveContainer>
          </Paper>
        </Grid>
      </Grid>
    </Box>
  );
};
