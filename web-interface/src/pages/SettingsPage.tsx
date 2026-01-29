import React from 'react';
import { Box, Paper, Typography, TextField, Button, Divider, Switch, FormControlLabel } from '@mui/material';
import { useSelector } from 'react-redux';
import { RootState } from '../store';

export const SettingsPage: React.FC = () => {
  const { user } = useSelector((state: RootState) => state.auth);

  return (
    <Box sx={{ maxWidth: 800 }}>
      <Typography variant="h4" sx={{ mb: 3 }}>Settings</Typography>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Profile</Typography>
        <Box component="form" sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField label="Username" defaultValue={user?.username} disabled />
          <TextField label="Email" defaultValue={user?.email} />
          <TextField label="Full Name" defaultValue={user?.full_name || ''} />
          <Button variant="contained" sx={{ alignSelf: 'flex-start' }}>Save Changes</Button>
        </Box>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Security</Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <TextField label="Current Password" type="password" />
          <TextField label="New Password" type="password" />
          <TextField label="Confirm New Password" type="password" />
          <Button variant="contained" sx={{ alignSelf: 'flex-start' }}>Change Password</Button>
        </Box>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Preferences</Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <FormControlLabel control={<Switch defaultChecked />} label="Enable notifications" />
          <FormControlLabel control={<Switch defaultChecked />} label="Dark mode" />
          <FormControlLabel control={<Switch />} label="Compact view" />
          <FormControlLabel control={<Switch defaultChecked />} label="Auto-save conversations" />
        </Box>
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>API Keys</Typography>
        <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
          Manage your API keys for programmatic access.
        </Typography>
        <Button variant="outlined">Generate New API Key</Button>
      </Paper>
    </Box>
  );
};
