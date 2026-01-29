import React, { useState, useEffect, useRef } from 'react';
import {
  Box, Paper, TextField, IconButton, Typography, List, ListItem, ListItemText, Avatar, CircularProgress, Divider
} from '@mui/material';
import { Send, Add } from '@mui/icons-material';
import { useDispatch, useSelector } from 'react-redux';
import ReactMarkdown from 'react-markdown';
import { RootState, chatActions } from '../store';
import { sessionApi } from '../services/api';
import { wsService } from '../services/websocket';
import { Message, Session } from '../types';

export const ChatPage: React.FC = () => {
  const dispatch = useDispatch();
  const { sessions, currentSession, messages, loading } = useSelector((state: RootState) => state.chat);
  const { token } = useSelector((state: RootState) => state.auth);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [streamingContent, setStreamingContent] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    loadSessions();
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingContent]);

  useEffect(() => {
    if (currentSession && token) {
      wsService.connect(currentSession.id, token).then(() => {
        wsService.on('chunk', (data) => {
          setStreamingContent((prev) => prev + data.content);
        });
        wsService.on('typing', (data) => {
          if (data.status === 'start') {
            setIsTyping(true);
            setStreamingContent('');
          } else {
            setIsTyping(false);
          }
        });
        wsService.on('message_complete', (data) => {
          setStreamingContent('');
          const message: Message = {
            id: data.message_id,
            session_id: currentSession.id,
            role: data.role,
            content: data.content,
            content_type: 'text',
            created_at: data.created_at,
          };
          dispatch(chatActions.addMessage(message));
        });
      });
      return () => wsService.disconnect();
    }
  }, [currentSession, token, dispatch]);

  const loadSessions = async () => {
    try {
      const response = await sessionApi.getSessions();
      dispatch(chatActions.setSessions(response.data));
    } catch (error) {
      console.error('Failed to load sessions:', error);
    }
  };

  const loadMessages = async (sessionId: string) => {
    try {
      const response = await sessionApi.getMessages(sessionId);
      dispatch(chatActions.setMessages(response.data));
    } catch (error) {
      console.error('Failed to load messages:', error);
    }
  };

  const createNewSession = async () => {
    try {
      const response = await sessionApi.createSession({ title: `New Chat ${new Date().toLocaleDateString()}` });
      dispatch(chatActions.addSession(response.data));
      selectSession(response.data);
    } catch (error) {
      console.error('Failed to create session:', error);
    }
  };

  const selectSession = (session: Session) => {
    dispatch(chatActions.setCurrentSession(session));
    loadMessages(session.id);
  };

  const handleSend = async () => {
    if (!input.trim() || !currentSession) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      session_id: currentSession.id,
      role: 'user',
      content: input,
      content_type: 'text',
      created_at: new Date().toISOString(),
    };
    dispatch(chatActions.addMessage(userMessage));
    setInput('');

    if (wsService.isConnected()) {
      wsService.sendMessage(input);
    } else {
      try {
        dispatch(chatActions.setLoading(true));
        const response = await sessionApi.chat(currentSession.id, input);
        dispatch(chatActions.addMessage(response.data.message));
      } catch (error) {
        console.error('Failed to send message:', error);
      } finally {
        dispatch(chatActions.setLoading(false));
      }
    }
  };

  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <Box sx={{ display: 'flex', height: 'calc(100vh - 100px)' }}>
      {/* Sessions List */}
      <Paper sx={{ width: 280, mr: 2, overflow: 'auto' }}>
        <Box sx={{ p: 2, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <Typography variant="h6">Conversations</Typography>
          <IconButton onClick={createNewSession} color="primary" size="small">
            <Add />
          </IconButton>
        </Box>
        <Divider />
        <List>
          {sessions.map((session) => (
            <ListItem
              button
              key={session.id}
              selected={currentSession?.id === session.id}
              onClick={() => selectSession(session)}
            >
              <ListItemText
                primary={session.title || 'Untitled'}
                secondary={new Date(session.created_at).toLocaleDateString()}
                primaryTypographyProps={{ noWrap: true }}
              />
            </ListItem>
          ))}
        </List>
      </Paper>

      {/* Chat Area */}
      <Paper sx={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        {currentSession ? (
          <>
            <Box sx={{ p: 2, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="h6">{currentSession.title || 'Chat'}</Typography>
            </Box>
            <Box sx={{ flex: 1, overflow: 'auto', p: 2 }}>
              {messages.map((message) => (
                <Box
                  key={message.id}
                  sx={{
                    display: 'flex',
                    mb: 2,
                    flexDirection: message.role === 'user' ? 'row-reverse' : 'row',
                  }}
                >
                  <Avatar
                    sx={{
                      bgcolor: message.role === 'user' ? 'primary.main' : 'secondary.main',
                      mx: 1,
                    }}
                  >
                    {message.role === 'user' ? 'U' : 'A'}
                  </Avatar>
                  <Paper
                    sx={{
                      p: 2,
                      maxWidth: '70%',
                      bgcolor: message.role === 'user' ? 'primary.light' : 'grey.100',
                    }}
                  >
                    <ReactMarkdown>{message.content}</ReactMarkdown>
                  </Paper>
                </Box>
              ))}
              {(isTyping || streamingContent) && (
                <Box sx={{ display: 'flex', mb: 2 }}>
                  <Avatar sx={{ bgcolor: 'secondary.main', mx: 1 }}>A</Avatar>
                  <Paper sx={{ p: 2, maxWidth: '70%', bgcolor: 'grey.100' }}>
                    {streamingContent ? (
                      <ReactMarkdown>{streamingContent}</ReactMarkdown>
                    ) : (
                      <CircularProgress size={20} />
                    )}
                  </Paper>
                </Box>
              )}
              <div ref={messagesEndRef} />
            </Box>
            <Box sx={{ p: 2, borderTop: 1, borderColor: 'divider' }}>
              <Box sx={{ display: 'flex', alignItems: 'flex-end' }}>
                <TextField
                  fullWidth
                  multiline
                  maxRows={4}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyPress={handleKeyPress}
                  placeholder="Type your message..."
                  disabled={loading || isTyping}
                />
                <IconButton
                  color="primary"
                  onClick={handleSend}
                  disabled={!input.trim() || loading || isTyping}
                  sx={{ ml: 1 }}
                >
                  <Send />
                </IconButton>
              </Box>
            </Box>
          </>
        ) : (
          <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
            <Typography color="textSecondary">Select or create a conversation to start chatting</Typography>
          </Box>
        )}
      </Paper>
    </Box>
  );
};
