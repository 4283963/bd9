import { useEffect, useRef, useCallback } from 'react';
import { useSimulationStore } from '../store/useSimulationStore';
import { EventType } from '../types/paddle';
import type { PaddleMetric, WSEvent, AccidentData } from '../types/paddle';

export function useWebSocket(wsUrl: string) {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectRef = useRef<number>(0);
  const setPaddleData = useSimulationStore((state) => state.setPaddleData);
  const setConnected = useSimulationStore((state) => state.setConnected);
  const triggerAccident = useSimulationStore((state) => state.triggerAccident);
  const resolveAccident = useSimulationStore((state) => state.resolveAccident);

  const handleMessage = useCallback((rawData: string) => {
    try {
      const parsed = JSON.parse(rawData);

      if ('type' in parsed) {
        const event = parsed as WSEvent;

        if (event.type === EventType.METRIC) {
          setPaddleData(event.data as PaddleMetric);
        } else if (event.type === EventType.ACCIDENT) {
          triggerAccident(event.data as AccidentData);
        } else if (event.type === EventType.ACCIDENT_END) {
          resolveAccident();
        } else {
          console.warn('Unknown WebSocket event type:', event.type);
        }
      } else {
        setPaddleData(parsed as PaddleMetric);
      }
    } catch (e) {
      console.error('Failed to parse WebSocket message:', e);
    }
  }, [setPaddleData, triggerAccident, resolveAccident]);

  const connect = useCallback(() => {
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        console.log('WebSocket connected');
        setConnected(true);
        reconnectRef.current = 0;
      };

      ws.onmessage = (event) => {
        handleMessage(event.data);
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        console.log('WebSocket disconnected');
        setConnected(false);

        if (reconnectRef.current < 10) {
          reconnectRef.current++;
          const delay = Math.min(1000 * reconnectRef.current, 10000);
          setTimeout(() => {
            connect();
          }, delay);
        }
      };
    } catch (e) {
      console.error('Failed to create WebSocket:', e);
    }
  }, [wsUrl, handleMessage, setConnected]);

  useEffect(() => {
    connect();

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const disconnect = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
  }, []);

  return { disconnect };
}
