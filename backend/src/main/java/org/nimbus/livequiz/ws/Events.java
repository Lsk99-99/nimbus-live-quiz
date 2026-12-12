package org.nimbus.livequiz.ws;

import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;

@Component
public class Events {
    private final SimpMessagingTemplate template;
    public Events(SimpMessagingTemplate template) { this.template = template; }

    public static Map<String, Object> of(String type, Object... kv) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("type", type);
        for (int i = 0; i + 1 < kv.length; i += 2) m.put((String) kv[i], kv[i + 1]);
        return m;
    }

    public static String playerUser(long playerId) { return "p-" + playerId; }

    public void toAll(String code, Map<String, Object> event) { template.convertAndSend("/topic/session/" + code, event); }
    public void toAdmin(String code, Map<String, Object> event) { template.convertAndSend("/topic/session/" + code + "/admin", event); }
    public void toPlayer(long playerId, Map<String, Object> event) {
        template.convertAndSendToUser(playerUser(playerId), "/queue/events", event);
    }
}
