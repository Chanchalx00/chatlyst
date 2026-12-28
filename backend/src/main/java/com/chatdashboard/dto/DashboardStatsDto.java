package com.chatdashboard.dto;

public class DashboardStatsDto {
    private long totalUsers;
    private long onlineUsers;
    private long totalGroups;
    private long totalMessages;
    private long mediaFilesShared;

    public DashboardStatsDto(long totalUsers, long onlineUsers, long totalGroups, long totalMessages, long mediaFilesShared) {
        this.totalUsers = totalUsers;
        this.onlineUsers = onlineUsers;
        this.totalGroups = totalGroups;
        this.totalMessages = totalMessages;
        this.mediaFilesShared = mediaFilesShared;
    }

    public long getTotalUsers() { return totalUsers; }
    public long getOnlineUsers() { return onlineUsers; }
    public long getTotalGroups() { return totalGroups; }
    public long getTotalMessages() { return totalMessages; }
    public long getMediaFilesShared() { return mediaFilesShared; }
}
