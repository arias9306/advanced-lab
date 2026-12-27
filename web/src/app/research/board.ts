import { type AGUIEvent, EventType } from '@ag-ui/client';

export interface Lane {
  id: string;
  name: string;
  text: string;
  status: 'working' | 'done' | 'failed';
}
export interface Board {
  lanes: Lane[];
  answer: string;
}
export interface ResearchState {
  topic: string;
  findings: { from: string; text: string }[];
}

export const emptyBoard: Board = { lanes: [], answer: '' };

// Old board + one event = new board. No Angular and no network in here.
export function applyEvent(board: Board, event: AGUIEvent): Board {
  const change = (id: string | undefined, edit: (lane: Lane) => Partial<Lane>): Board => ({
    ...board,
    lanes: board.lanes.map((lane) => (lane.id === id ? { ...lane, ...edit(lane) } : lane)),
  });

  switch (event.type) {
    case EventType.RUN_STARTED:
      return emptyBoard;
    case EventType.SUBAGENT_STARTED:
      return {
        ...board,
        lanes: [
          ...board.lanes,
          { id: event.subagentRunId, name: event.name, text: '', status: 'working' },
        ],
      };
    case EventType.TEXT_MESSAGE_CONTENT:
      return event.subagentRunId
        ? change(event.subagentRunId, (lane) => ({ text: lane.text + event.delta }))
        : { ...board, answer: board.answer + event.delta };
    case EventType.SUBAGENT_FINISHED:
      return change(event.subagentRunId, () => ({ status: 'done' }));
    case EventType.SUBAGENT_ERROR:
      return change(event.subagentRunId, () => ({ status: 'failed' }));
    default:
      return board;
  }
}
