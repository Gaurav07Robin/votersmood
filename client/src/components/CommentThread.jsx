import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api/client';
import StreakBadge from './StreakBadge';
import { formatCompactNumber } from '../utils/formatters';

const sortCommentsByFiveMinRule = (commentList, allCommentsList) => {
  const FIVE_MINUTES_MS = 5 * 60 * 1000;
  const now = Date.now();

  return [...commentList].sort((a, b) => {
    const timeA = new Date(a.createdAt || 0).getTime();
    const timeB = new Date(b.createdAt || 0).getTime();
    const isNewA = (now - timeA) <= FIVE_MINUTES_MS;
    const isNewB = (now - timeB) <= FIVE_MINUTES_MS;

    if (isNewA && !isNewB) return -1;
    if (!isNewA && isNewB) return 1;
    if (isNewA && isNewB) return timeB - timeA;

    const childCountA = allCommentsList.filter(c => c.parentId === a.id).length;
    const childCountB = allCommentsList.filter(c => c.parentId === b.id).length;
    const scoreA = (a.agreeCount || 0) + (a.funnyCount || 0) + childCountA;
    const scoreB = (b.agreeCount || 0) + (b.funnyCount || 0) + childCountB;

    if (scoreB !== scoreA) return scoreB - scoreA;
    return timeB - timeA;
  });
};

function CommentBubble({ comment, allComments, onReplySubmit, onDeleteComment, user, userProfile, isAdmin, level = 0 }) {
  const [showReplyForm, setShowReplyForm] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [agree, setAgree] = useState(Math.max(0, comment.agreeCount || 0));
  const [funny, setFunny] = useState(Math.max(0, comment.funnyCount || 0));
  const [hasAgreed, setHasAgreed] = useState(false);
  const [hasFunny, setHasFunny] = useState(false);

  const isTopLevel = !comment.parentId;
  const rawChildComments = allComments.filter(c => c.parentId === comment.id);
  const childComments = sortCommentsByFiveMinRule(rawChildComments, allComments);

  const isCurrentUser = user && (
    (comment.authorId && comment.authorId === user.uid) ||
    (comment.authorName && (comment.authorName === user.displayName || comment.authorName === user.name || comment.authorName === user.email?.split('@')[0].toUpperCase()))
  );

  const activeUserAvatar = isCurrentUser ? (userProfile?.avatarUrl || user?.avatarUrl) : null;
  const avatarUrl = activeUserAvatar
    || comment.authorAvatar
    || `https://api.dicebear.com/10.x/avataaars/svg?seed=${encodeURIComponent(comment.authorId || comment.authorName || 'voter')}`;

  const showVerifiedTick = (isCurrentUser && (userProfile?.isVerifiedStreak || user?.isVerifiedStreak)) || comment.isVerified === true;

  const handleCommentReaction = async (type) => {
    if (!user) {
      alert('Please sign in or register to endorse responses.');
      return;
    }

    try {
      if (type === 'agree') {
        setHasAgreed(!hasAgreed);
        setAgree(prev => (hasAgreed ? Math.max(0, prev - 1) : prev + 1));
      } else if (type === 'funny') {
        setHasFunny(!hasFunny);
        setFunny(prev => (hasFunny ? Math.max(0, prev - 1) : prev + 1));
      }

      const res = await api.toggleReaction({ targetId: comment.id, targetType: 'comment', reactionType: type });
      if (res && typeof res.newCount === 'number') {
        if (type === 'agree') setAgree(Math.max(0, res.newCount));
        if (type === 'funny') setFunny(Math.max(0, res.newCount));
      }
    } catch {}
  };

  const handleSendReply = (e) => {
    e.preventDefault();
    if (!replyText.trim() || replyText.length > 50) return;
    onReplySubmit(comment.id, replyText.trim());
    setReplyText('');
    setShowReplyForm(false);
  };

  const formatCommentDate = (ts) => {
    if (!ts) return 'JUST NOW';
    if (typeof ts === 'string') return ts.toUpperCase();
    const d = new Date(ts);
    const diff = Math.floor((Date.now() - d.getTime()) / (1000 * 60));
    if (diff < 60) return `${Math.max(1, diff)} MINS AGO`;
    if (diff < 1440) return `${Math.floor(diff / 60)} HOURS AGO`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', marginTop: level > 0 ? '4px' : '6px' }}>
      <div
        style={{
          width: '100%',
          backgroundColor: isTopLevel ? 'var(--paper-canvas)' : 'var(--paper-sheet)',
          border: '1px solid var(--rule-light)',
          padding: '10px 12px'
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img
              src={avatarUrl}
              alt={comment.authorName}
              style={{ width: '22px', height: '22px', backgroundColor: '#FFFFFF', border: '1px solid var(--ink-black)', flexShrink: 0 }}
            />
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '10.5px', color: 'var(--ink-black)' }}>
                {comment.authorName}
              </span>
              {showVerifiedTick && <StreakBadge isVerified={true} size="13px" fontSize="8px" />}
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-pewter)' }}>
                • {formatCommentDate(comment.createdAt)}
              </span>
            </div>
          </div>

          {(isAdmin || user?.uid === comment.authorId) && (
            <button
              onClick={() => onDeleteComment(comment.id)}
              className="btn-ghost"
              style={{ fontSize: '10px', padding: '2px 4px' }}
            >
              ✕
            </button>
          )}
        </div>

        <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '14.5px', lineHeight: 1.55, color: 'var(--ink-charcoal)', marginBottom: '8px', wordBreak: 'break-word', paddingLeft: '30px' }}>
          {comment.content}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', paddingLeft: '30px' }}>
          <button
            type="button"
            onClick={() => handleCommentReaction('agree')}
            className={`broadsheet-tab ${hasAgreed ? 'active' : ''}`}
            style={{ padding: '2px 8px', fontSize: '10px' }}
          >
            ▲ {formatCompactNumber(agree)}
          </button>

          <button
            type="button"
            onClick={() => handleCommentReaction('funny')}
            className={`broadsheet-tab ${hasFunny ? 'active' : ''}`}
            style={{ padding: '2px 8px', fontSize: '10px' }}
          >
            ✦ {formatCompactNumber(funny)}
          </button>

          <button
            type="button"
            onClick={() => setShowReplyForm(!showReplyForm)}
            className="btn-ghost"
            style={{ fontSize: '10px', padding: '2px 6px' }}
          >
            ↪ REPLY
          </button>
        </div>

        {showReplyForm && (
          <form
            onSubmit={handleSendReply}
            style={{
              marginLeft: '30px',
              marginTop: '8px',
              paddingTop: '8px',
              borderTop: '1px solid var(--rule-light)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              width: 'calc(100% - 30px)'
            }}
          >
            <input
              type="text"
              className="borderless-input"
              value={replyText}
              onChange={(e) => setReplyText(e.target.value.slice(0, 50))}
              placeholder={`Reply to ${comment.authorName} (max 50 chars)...`}
              maxLength={50}
              autoFocus
              style={{ flex: 1, fontSize: '13.5px', fontFamily: 'var(--font-editorial)', padding: '4px 0' }}
            />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-pewter)', flexShrink: 0 }}>
              {replyText.length}/50
            </span>
            <button
              type="submit"
              className="btn-primary"
              disabled={!replyText.trim()}
              style={{ height: '28px', fontSize: '10px', padding: '0 10px' }}
            >
              SEND
            </button>
          </form>
        )}
      </div>

      {childComments.length > 0 && (
        <div style={{ paddingLeft: '16px', borderLeft: '1px solid var(--ink-black)', marginLeft: '10px', marginTop: '2px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
          {childComments.map(child => (
            <CommentBubble
              key={child.id}
              comment={child}
              allComments={allComments}
              onReplySubmit={onReplySubmit}
              onDeleteComment={onDeleteComment}
              user={user}
              userProfile={userProfile}
              isAdmin={isAdmin}
              level={level + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export default function CommentThread({ postId }) {
  const { user, userProfile, isAdmin } = useAuth();
  const [comments, setComments] = useState([]);
  const [newTopComment, setNewTopComment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [showMainInput, setShowMainInput] = useState(true);

  useEffect(() => {
    let isMounted = true;

    const fetchLatestComments = (showLoading = false) => {
      if (showLoading) setIsLoading(true);
      api.getComments(postId).then(data => {
        if (isMounted) {
          setComments(data || []);
          setIsLoading(false);
        }
      }).catch(() => {
        if (isMounted) setIsLoading(false);
      });
    };

    fetchLatestComments(true);
    const intervalId = setInterval(() => fetchLatestComments(false), 60000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [postId]);

  const handleAddComment = async (parentId, text) => {
    if (!text || !text.trim()) return;
    try {
      const created = await api.createComment({
        postId,
        parentId: parentId || null,
        content: text.trim(),
        authorAvatar: userProfile?.avatarUrl || user?.avatarUrl
      });
      setComments(prev => [...prev, created]);
      setShowMainInput(false);
    } catch {}
  };

  const handleDeleteComment = async (commentId) => {
    if (!window.confirm('Remove this response?')) return;
    try {
      await api.deleteComment(commentId);
      setComments(prev => prev.filter(c => c.id !== commentId && c.parentId !== commentId));
    } catch {
      setComments(prev => prev.filter(c => c.id !== commentId && c.parentId !== commentId));
    }
  };

  const handleTopSubmit = (e) => {
    e.preventDefault();
    if (!newTopComment.trim() || newTopComment.length > 500) return;
    handleAddComment(null, newTopComment.trim());
    setNewTopComment('');
  };

  const handleTextareaInput = (e) => {
    setNewTopComment(e.target.value.slice(0, 500));
    e.target.style.height = 'auto';
    e.target.style.height = Math.max(40, e.target.scrollHeight) + 'px';
  };

  const rawTopComments = comments.filter(c => !c.parentId);
  const topLevelComments = sortCommentsByFiveMinRule(rawTopComments, comments);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {showMainInput && (
        <form
          onSubmit={handleTopSubmit}
          style={{
            display: 'flex',
            alignItems: 'flex-end',
            gap: '12px',
            backgroundColor: 'var(--paper-canvas)',
            border: '1px solid var(--rule-hairline)',
            padding: '8px 12px',
            width: '100%'
          }}
        >
          <textarea
            className="borderless-input"
            value={newTopComment}
            onChange={handleTextareaInput}
            placeholder={user ? 'Add a reader response (max 500 characters)...' : 'Sign in to file a response...'}
            maxLength={500}
            disabled={!user}
            rows={1}
            style={{
              flex: 1,
              fontFamily: 'var(--font-editorial)',
              fontSize: '14px',
              lineHeight: 1.5,
              padding: '2px 0',
              minHeight: '28px',
              color: 'var(--ink-black)'
            }}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-pewter)' }}>
              {newTopComment.length}/500
            </span>
            <button
              type="submit"
              className="btn-primary"
              disabled={!user || !newTopComment.trim()}
              style={{ height: '28px', fontSize: '10px', padding: '0 12px' }}
            >
              FILE RESPONSE
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div style={{ fontFamily: 'var(--font-mono)', fontSize: '10.5px', color: 'var(--ink-pewter)' }}>
          LOADING CORRESPONDENCE...
        </div>
      ) : topLevelComments.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
          {topLevelComments.map(comment => (
            <CommentBubble
              key={comment.id}
              comment={comment}
              allComments={comments}
              onReplySubmit={(parentId, text) => handleAddComment(parentId, text)}
              onDeleteComment={handleDeleteComment}
              user={user}
              userProfile={userProfile}
              isAdmin={isAdmin}
              level={0}
            />
          ))}
        </div>
      ) : (
        <div style={{ fontFamily: 'var(--font-editorial)', fontStyle: 'italic', fontSize: '13.5px', color: 'var(--ink-pewter)' }}>
          No reader responses filed yet.
        </div>
      )}
    </div>
  );
}
