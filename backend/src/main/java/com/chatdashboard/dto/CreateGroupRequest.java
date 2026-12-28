package com.chatdashboard.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.List;

public class CreateGroupRequest {
    @NotBlank(message = "Group name is required")
    @Size(min = 2, max = 120, message = "Group name must be 2–120 characters")
    private String name;

    @Size(max = 400, message = "Description must be at most 400 characters")
    private String description;

    private List<Long> memberIds;

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }

    public List<Long> getMemberIds() { return memberIds; }
    public void setMemberIds(List<Long> memberIds) { this.memberIds = memberIds; }
}
