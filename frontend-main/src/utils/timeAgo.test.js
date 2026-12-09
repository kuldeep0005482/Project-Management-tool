import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { timeAgo } from './timeAgo';

describe('timeAgo', () => {
  const now = new Date('2024-01-15T12:00:00Z');

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('returns "just now" for less than 60 seconds', () => {
    const date = new Date(now.getTime() - 30 * 1000).toISOString();
    expect(timeAgo(date)).toBe('just now');
  });

  it('returns minutes ago for less than an hour', () => {
    const date = new Date(now.getTime() - 5 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('5m ago');
  });

  it('returns hours ago for less than a day', () => {
    const date = new Date(now.getTime() - 3 * 60 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('3h ago');
  });

  it('returns days ago for less than a week', () => {
    const date = new Date(now.getTime() - 2 * 24 * 60 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('2d ago');
  });

  it('returns weeks ago for less than a month', () => {
    const date = new Date(now.getTime() - 10 * 24 * 60 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('1w ago');
  });

  it('returns months ago for less than a year', () => {
    const date = new Date(now.getTime() - 60 * 24 * 60 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('2mo ago');
  });

  it('returns years ago for a year or more', () => {
    const date = new Date(now.getTime() - 400 * 24 * 60 * 60 * 1000).toISOString();
    expect(timeAgo(date)).toBe('1y ago');
  });
});