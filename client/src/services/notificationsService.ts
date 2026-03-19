import { parseResponse } from './api';

export interface Notification {
  notification_id: number;
  notification_type: string;
  title: string;
  body: string | null;
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
  unread_count: number;
}

export interface NotificationCountResponse {
  unread_count: number;
}

export interface PushSubscriptionKeyResponse {
  public_key: string;
}

export async function getNotifications(limit = 5): Promise<NotificationsResponse> {
  const res = await fetch(`/api/notifications?limit=${limit}`, { credentials: 'include' });
  return parseResponse<NotificationsResponse>(res);
}

export async function getNotificationCount(): Promise<NotificationCountResponse> {
  const res = await fetch('/api/notifications/count', { credentials: 'include' });
  return parseResponse<NotificationCountResponse>(res);
}

export async function markNotificationsRead(notificationIds?: number[]): Promise<{ success: boolean }> {
  const res = await fetch('/api/notifications/mark-read', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ notification_ids: notificationIds }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function getPushSubscriptionKey(): Promise<PushSubscriptionKeyResponse> {
  const res = await fetch('/api/notifications/push-subscription/key', { credentials: 'include' });
  return parseResponse<PushSubscriptionKeyResponse>(res);
}

export async function deletePushSubscription(endpoint: string): Promise<{ success: boolean }> {
  const res = await fetch('/api/notifications/push-subscription', {
    method: 'DELETE',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint }),
  });
  return parseResponse<{ success: boolean }>(res);
}

export async function createPushSubscription(subscription: { endpoint: string; keys: Record<string, string> }): Promise<{ success: boolean }> {
  const res = await fetch('/api/notifications/push-subscription', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: subscription.endpoint, keys: subscription.keys }),
  });
  return parseResponse<{ success: boolean }>(res);
}
