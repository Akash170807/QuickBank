package com.novabank.concurrency;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.messaging.simp.SimpMessagingTemplate;

import java.util.Map;

/**
 * Runnable task dispatching real-time WebSocket notifications asynchronously.
 */
public class NotificationDispatcherTask implements Runnable {
    private static final Logger log = LoggerFactory.getLogger(NotificationDispatcherTask.class);

    private final SimpMessagingTemplate messagingTemplate;
    private final Long userId;
    private final Map<String, Object> payload;

    public NotificationDispatcherTask(
        SimpMessagingTemplate messagingTemplate,
        Long userId,
        Map<String, Object> payload
    ) {
        this.messagingTemplate = messagingTemplate;
        this.userId = userId;
        this.payload = payload;
    }

    @Override
    public void run() {
        try {
            messagingTemplate.convertAndSend("/topic/notifications/" + userId, payload);
        } catch (Exception ex) {
            log.warn("Background WebSocket dispatch failed for user {}: {}", userId, ex.getMessage());
        }
    }
}
