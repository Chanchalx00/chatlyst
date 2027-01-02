package com.chatdashboard.security;

import com.chatdashboard.entity.Role;
import com.chatdashboard.entity.User;
import com.chatdashboard.repository.GroupMemberRepository;
import com.chatdashboard.repository.UserRepository;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.messaging.support.MessageHeaderAccessor;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.stereotype.Component;

import java.security.Principal;

@Component
public class WebSocketAuthInterceptor implements ChannelInterceptor {

    private final JwtService jwtService;
    private final CustomUserDetailsService userDetailsService;
    private final UserRepository userRepository;
    private final GroupMemberRepository groupMemberRepository;

    public WebSocketAuthInterceptor(
            JwtService jwtService,
            CustomUserDetailsService userDetailsService,
            UserRepository userRepository,
            GroupMemberRepository groupMemberRepository
    ) {
        this.jwtService = jwtService;
        this.userDetailsService = userDetailsService;
        this.userRepository = userRepository;
        this.groupMemberRepository = groupMemberRepository;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = MessageHeaderAccessor.getAccessor(message, StompHeaderAccessor.class);
        if (accessor == null) return message;

        if (StompCommand.CONNECT.equals(accessor.getCommand())) {
            String authHeader = accessor.getFirstNativeHeader("Authorization");
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                throw new IllegalArgumentException("Missing Authorization header on WebSocket CONNECT");
            }

            String token = authHeader.substring(7).trim();
            if (!jwtService.isValid(token)) {
                throw new IllegalArgumentException("Invalid or expired JWT token");
            }

            String email = jwtService.extractEmail(token);
            UserDetails userDetails = userDetailsService.loadUserByUsername(email);
            UsernamePasswordAuthenticationToken auth = new UsernamePasswordAuthenticationToken(
                    userDetails, null, userDetails.getAuthorities()
            );
            accessor.setUser(auth);
        } else if (StompCommand.SUBSCRIBE.equals(accessor.getCommand())) {
            String destination = accessor.getDestination();
            if (destination != null && destination.startsWith("/topic/groups/")) {
                Principal principal = accessor.getUser();
                if (principal == null) {
                    throw new IllegalArgumentException("Authentication required to subscribe to group topic");
                }
                String rawId = destination.substring("/topic/groups/".length()).split("/")[0];
                Long groupId = Long.parseLong(rawId);
                User user = userRepository.findByEmailIgnoreCase(principal.getName())
                        .orElseThrow(() -> new IllegalArgumentException("User not found"));
                if (user.getRole() != Role.ADMIN && !groupMemberRepository.existsByGroupIdAndUserId(groupId, user.getId())) {
                    throw new IllegalArgumentException("Not a member of group " + groupId);
                }
            } else if (destination != null && destination.startsWith("/topic/users/")) {
                Principal principal = accessor.getUser();
                if (principal == null) {
                    throw new IllegalArgumentException("Authentication required to subscribe to user notifications");
                }
                String rawId = destination.substring("/topic/users/".length()).split("/")[0];
                Long targetUserId = Long.parseLong(rawId);
                User user = userRepository.findByEmailIgnoreCase(principal.getName())
                        .orElseThrow(() -> new IllegalArgumentException("User not found"));
                if (user.getRole() != Role.ADMIN && !user.getId().equals(targetUserId)) {
                    throw new IllegalArgumentException("Cannot subscribe to another user's notifications");
                }
            }
        }

        return message;
    }
}
