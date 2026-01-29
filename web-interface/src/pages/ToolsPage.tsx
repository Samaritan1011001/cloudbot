import React, { useState, useEffect } from 'react';
import {
  Box, Paper, Typography, Grid, Card, CardContent, CardActions, Button, Chip, TextField, InputAdornment, Tab, Tabs
} from '@mui/material';
import { Search, PlayArrow } from '@mui/icons-material';
import { toolApi } from '../services/api';
import { Tool } from '../types';

export const ToolsPage: React.FC = () => {
  const [tools, setTools] = useState<Tool[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [toolsRes, categoriesRes] = await Promise.all([
        toolApi.getTools(),
        toolApi.getCategories(),
      ]);
      setTools(toolsRes.data);
      setCategories(categoriesRes.data.categories || []);
    } catch (error) {
      console.error('Failed to load tools:', error);
    } finally {
      setLoading(false);
    }
  };

  const filteredTools = tools.filter((tool) => {
    const matchesCategory = selectedCategory === 'all' || tool.category === selectedCategory;
    const matchesSearch = tool.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      tool.description?.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  return (
    <Box>
      <Box sx={{ mb: 3, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <Typography variant="h4">Tools</Typography>
        <TextField
          placeholder="Search tools..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          size="small"
          InputProps={{
            startAdornment: <InputAdornment position="start"><Search /></InputAdornment>,
          }}
          sx={{ width: 300 }}
        />
      </Box>

      <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 3 }}>
        <Tabs value={selectedCategory} onChange={(_, v) => setSelectedCategory(v)}>
          <Tab label="All" value="all" />
          {categories.map((cat) => (
            <Tab key={cat} label={cat} value={cat} />
          ))}
        </Tabs>
      </Box>

      <Grid container spacing={3}>
        {filteredTools.map((tool) => (
          <Grid item xs={12} sm={6} md={4} key={tool.id}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', mb: 1 }}>
                  <Typography variant="h6">{tool.display_name || tool.name}</Typography>
                  <Chip
                    label={tool.is_enabled ? 'Enabled' : 'Disabled'}
                    color={tool.is_enabled ? 'success' : 'default'}
                    size="small"
                  />
                </Box>
                <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
                  {tool.description || 'No description available'}
                </Typography>
                <Box sx={{ display: 'flex', gap: 1 }}>
                  <Chip label={tool.implementation_type} size="small" variant="outlined" />
                  <Chip label={`v${tool.version}`} size="small" variant="outlined" />
                  {tool.category && <Chip label={tool.category} size="small" />}
                </Box>
              </CardContent>
              <CardActions>
                <Button size="small" startIcon={<PlayArrow />} disabled={!tool.is_enabled}>
                  Execute
                </Button>
                <Button size="small">View Details</Button>
              </CardActions>
            </Card>
          </Grid>
        ))}
      </Grid>

      {filteredTools.length === 0 && !loading && (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="textSecondary">No tools found</Typography>
        </Paper>
      )}
    </Box>
  );
};
