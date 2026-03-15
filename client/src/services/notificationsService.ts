import { parseResponse } from './api';

export interface Notification {
  notification_id: number;
  type: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NotificationsResponse {
  notifications: Notification[];
}

export interface NotificationCountResponse {
  count: number;
}

export interface PushSubscriptionKeyResponse {
  key: string;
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

export async function createPushSubscription(subscription: PushSubscriptionJSON): Promise<{ success: boolean }> {
  const res = await fetch('/api/notifications/push-subscription', {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription),
  });
  return parseResponse<{ success: boolean }>(res);
}
