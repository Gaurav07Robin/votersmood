import React, { useState, useEffect, useRef } from 'react';
import CommentThread from './CommentThread';
import PollCard from './PollCard';
import StreakBadge from './StreakBadge';
import SharePostModal from './SharePostModal';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { formatCompactNumber } from '../utils/formatters';

export default function PostCard({ post, onDelete }) {
  const { user, userProfile, isAdmin } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const [agreeCount, setAgreeCount] = useState(Math.max(0, post.agreeCount || 0));
  const [funnyCount, setFunnyCount] = useState(Math.max(0, post.funnyCount || 0));
  const [hasAgreed, setHasAgreed] = useState(false);
  const [hasFunny, setHasFunny] = useState(false);
  const [isDeleted, setIsDeleted] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isHighlighted, setIsHighlighted] = useState(false);

  const cardRef = useRef(null);

  useEffect(() => {
    setAgreeCount(Math.max(0, post.agreeCount || 0));
    setFunnyCount(Math.max(0, post.funnyCount || 0));
  }, [post.agreeCount, post.funnyCount]);

  useEffect(() => {
    if (!post?.id) return;

    const urlParams = new URLSearchParams(window.location.search);
    const targetPostId = urlParams.get('post');
    const hashId = window.location.hash.replace('#post-', '');

    if (targetPostId === post.id || hashId === post.id) {
      setIsHighlighted(true);
      setTimeout(() => {
        if (cardRef.current) {
          cardRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 300);

      const timer = setTimeout(() => setIsHighlighted(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [post?.id]);

  useEffect(() => {
    if (!user || !post.id) return;

    const cacheKey = `janmat_post_rxn_${user.uid}_${post.id}`;
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        if (parsed.agree !== undefined) setHasAgreed(parsed.agree);
        if (parsed.funny !== undefined) setHasFunny(parsed.funny);
      } catch {}
    }

    api.getUserReactions().then(res => {
      if (res && res.userReactions && res.userReactions[post.id]) {
        const rxns = res.userReactions[post.id];
        const hasAgree = !!rxns.agree;
        const hasFunny = !!rxns.funny;
        setHasAgreed(hasAgree);
        setHasFunny(hasFunny);
        localStorage.setItem(cacheKey, JSON.stringify({ agree: hasAgree, funny: hasFunny }));
      }
    }).catch(() => {});
  }, [user, post.id]);

  const formatDate = (timestamp) => {
    if (!timestamp) return 'RECENT';
    const date = new Date(timestamp);
    const diff = Math.floor((Date.now() - date.getTime()) / (1000 * 60));
    if (diff < 60) return `${Math.max(1, diff)} MINS AGO`;
    if (diff < 1440) return `${Math.floor(diff / 60)} HOURS AGO`;
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase();
  };

  const handleReaction = (type) => {
    if (!user) {
      alert('Please sign in or register to endorse public correspondence.');
      return;
    }

    const cacheKey = `janmat_post_rxn_${user.uid}_${post.id}`;

    if (type === 'agree') {
      const nextAgreed = !hasAgreed;
      setHasAgreed(nextAgreed);
      setAgreeCount(prev => (nextAgreed ? prev + 1 : Math.max(0, prev - 1)));
      localStorage.setItem(cacheKey, JSON.stringify({ agree: nextAgreed, funny: hasFunny }));
    } else if (type === 'funny') {
      const nextFunny = !hasFunny;
      setHasFunny(nextFunny);
      setFunnyCount(prev => (nextFunny ? prev + 1 : Math.max(0, prev - 1)));
      localStorage.setItem(cacheKey, JSON.stringify({ agree: hasAgreed, funny: nextFunny }));
    }

    api.toggleReaction({ targetId: post.id, targetType: 'post', reactionType: type })
      .then(res => {
        if (res && typeof res.newCount === 'number') {
          if (type === 'agree') setAgreeCount(Math.max(0, res.newCount));
          if (type === 'funny') setFunnyCount(Math.max(0, res.newCount));
        }
      })
      .catch(() => {});
  };

  const handleDeletePost = async () => {
    if (!window.confirm('Confirm removal of this filed letter?')) return;
    try {
      await api.deletePost(post.id);
      setIsDeleted(true);
      if (onDelete) onDelete(post.id);
    } catch {
      setIsDeleted(true);
    }
  };

  if (isDeleted) return null;

  const isCurrentUser = user && (
    (post.authorId && post.authorId === user.uid) ||
    (post.authorName && (post.authorName === user.displayName || post.authorName === user.name || post.authorName === user.email?.split('@')[0].toUpperCase()))
  );

  const activeUserAvatar = isCurrentUser ? (userProfile?.avatarUrl || user?.avatarUrl) : null;
  const authorAvatarUrl = activeUserAvatar
    || post.authorAvatar
    || `https://api.dicebear.com/10.x/avataaars/svg?seed=${encodeURIComponent(post.authorId || post.authorName || 'voter')}`;

  const showVerifiedTick = (isCurrentUser && (userProfile?.isVerifiedStreak || user?.isVerifiedStreak)) || post.isVerified === true;

  return (
    <>
      <article
        id={`post-${post.id}`}
        ref={cardRef}
        className="gazette-card"
        style={{
          borderLeft: post.isOpenQuestion ? '4px solid var(--ink-black)' : '1px solid var(--rule-hairline)',
          outline: isHighlighted ? '2px solid var(--ink-black)' : 'none',
          padding: '16px 18px',
          marginBottom: '16px',
          width: '100%'
        }}
      >
        {/* Byline & Dateline Header */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <img
              src={authorAvatarUrl}
              alt={post.authorName}
              style={{ width: '36px', height: '36px', border: '1px solid var(--ink-black)', backgroundColor: 'var(--paper-canvas)', flexShrink: 0 }}
            />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, fontSize: '11px', color: 'var(--ink-black)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {post.authorName || 'VERIFIED CITIZEN'}
                </span>
                {showVerifiedTick && <StreakBadge isVerified={true} size="15px" fontSize="9px" />}
              </div>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '9.5px', color: 'var(--ink-pewter)', marginTop: '1px' }}>
                FILED {formatDate(post.createdAt)}
              </span>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
            {post.isOpenQuestion && (
              <>
                <span className="badge badge-official">§ PUBLIC INQUIRY</span>
                {post.questionCategory && (
                  <span className="badge badge-verified">
                    {post.questionCategory.toUpperCase()}
                  </span>
                )}
              </>
            )}

            {post.topicTag && (
              <span className="badge badge-featured">
                #{post.topicTag.replace(/^#/, '')}
              </span>
            )}

            <button
              type="button"
              onClick={() => setIsShareOpen(true)}
              className="btn-ghost"
              style={{ fontSize: '9.5px', padding: '2px 6px' }}
              title="Share Letter"
            >
              SHARE
            </button>

            {(isAdmin || user?.uid === post.authorId) && (
              <button onClick={handleDeletePost} className="btn-ghost" style={{ fontSize: '10px', padding: '2px 6px' }} title="Remove Letter">
                ✕
              </button>
            )}
          </div>
        </div>

        {/* Letter Body */}
        <div style={{ fontFamily: 'var(--font-editorial)', fontSize: '15.5px', lineHeight: 1.65, color: 'var(--ink-charcoal)', marginBottom: '12px', wordBreak: 'break-word' }}>
          {post.content}
        </div>

        {post.poll && (
          <div style={{ marginBottom: '12px' }}>
            <PollCard poll={post.poll} />
          </div>
        )}

        {/* Action Ledger */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', paddingTop: '10px', borderTop: '1px solid var(--rule-light)' }}>
          <button
            type="button"
            onClick={() => handleReaction('agree')}
            className={`broadsheet-tab ${hasAgreed ? 'active' : ''}`}
            style={{ padding: '3px 10px', fontSize: '10.5px' }}
          >
            <span>▲ ENDORSE ({formatCompactNumber(agreeCount)})</span>
          </button>

          <button
            type="button"
            onClick={() => handleReaction('funny')}
            className={`broadsheet-tab ${hasFunny ? 'active' : ''}`}
            style={{ padding: '3px 10px', fontSize: '10.5px' }}
          >
            <span>✦ NOTABLE ({formatCompactNumber(funnyCount)})</span>
          </button>

          <button
            type="button"
            onClick={() => setShowComments(!showComments)}
            className="btn-ghost"
            style={{ fontSize: '10.5px', padding: '3px 8px' }}
          >
            ↪ {post.commentCount ? `${formatCompactNumber(post.commentCount)} ${post.commentCount === 1 ? 'RESPONSE' : 'RESPONSES'}` : 'RESPOND'}
          </button>
        </div>

        {showComments && (
          <div style={{ marginTop: '12px', paddingTop: '10px', borderTop: '1px solid var(--rule-light)' }}>
            <CommentThread postId={post.id} />
          </div>
        )}
      </article>

      <SharePostModal
        isOpen={isShareOpen}
        onClose={() => setIsShareOpen(false)}
        post={post}
      />
    </>
  );
}
