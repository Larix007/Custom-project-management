// Comments and history on any record: two tabs added to every drawer,
// whatever the pack and the kind of record.
import type { Register } from '../../shell/plugins';
import './comments.css';
import { canComment, CommentsPanel, countComments, HistoryPanel } from './Panels';

export const register: Register = (plugins) => {
  plugins.recordPanels.register('comments', { title: 'comments.tab', component: CommentsPanel, applies: canComment, count: countComments });
  plugins.recordPanels.register('history', { title: 'comments.history.tab', component: HistoryPanel, applies: canComment });
};
