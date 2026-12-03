/**
 * Ghost guide narrator (task 12.2).
 * Fixed-position speech bubble; the message swaps with a fade (Req 6.2).
 * The ghost itself floats gently via the CSS float keyframe.
 */

import { useApp } from '../state/AppContext';
import { getMessage } from '../lib/messages';

export function GhostGuide() {
  const { state } = useApp();
  const message = state.guideMessage || getMessage('welcome');

  return (
    <div className="ghost-guide" role="status" aria-live="polite">
      <div className="ghost-guide-inner">
        <span className="ghost-avatar" aria-hidden="true">👻</span>
        <p key={message} className="ghost-speech">
          {message}
        </p>
      </div>
    </div>
  );
}
