package org.nimbus.livequiz.bank;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Parses and validates JSON or CSV question banks. Never throws for bad content; returns errors instead. */
public final class QuestionBankParser {
    public static final long MAX_BYTES = 2L * 1024 * 1024;
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private QuestionBankParser() {}

    public static BankResult parse(String filename, byte[] bytes) {
        if (bytes == null || bytes.length == 0) return fail("File is empty");
        if (bytes.length > MAX_BYTES) return fail("File is larger than 2 MB");
        String text;
        try {
            text = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes)).toString();
        } catch (CharacterCodingException e) {
            return fail("File is not valid UTF-8 text");
        }
        if (text.startsWith("﻿")) text = text.substring(1);
        String name = filename == null ? "" : filename.toLowerCase(Locale.ROOT);
        try {
            if (name.endsWith(".json")) return QuestionValidator.validate(fromJson(text));
            if (name.endsWith(".csv")) return QuestionValidator.validate(fromCsv(text));
        } catch (IllegalArgumentException e) {
            return fail(e.getMessage());
        }
        return fail("Unsupported file type: use .json or .csv");
    }

    private static BankResult fail(String msg) { return new BankResult(List.of(), List.of(msg)); }

    static List<RawQuestion> fromJson(String text) {
        JsonNode root;
        try { root = MAPPER.readTree(text); }
        catch (Exception e) { throw new IllegalArgumentException("Invalid JSON: " + firstLine(e.getMessage())); }
        JsonNode arr = root == null ? null : (root.isArray() ? root : root.get("questions"));
        if (arr == null || !arr.isArray()) throw new IllegalArgumentException("JSON must contain a \"questions\" array");
        List<RawQuestion> out = new ArrayList<>();
        int n = 0;
        for (JsonNode q : arr) {
            n++;
            String src = "Question " + n;
            if (!q.isObject()) throw new IllegalArgumentException(src + ": must be an object");
            String id = scalar(q.get("id"));
            if (id == null) id = scalar(q.get("questionId"));
            List<String> opts = null;
            JsonNode o = q.get("options");
            if (o != null && o.isArray()) {
                opts = new ArrayList<>();
                for (JsonNode x : o) opts.add(x.isTextual() || x.isNumber() ? x.asText() : "");
            }
            out.add(new RawQuestion(id, scalar(q.get("question")), opts, scalar(q.get("correctAnswer")), src));
        }
        return out;
    }

    /** Header: id,question,option1,option2,option3,option4,correctAnswer (id column optional). */
    static List<RawQuestion> fromCsv(String text) {
        List<List<String>> rows = CsvReader.read(text);
        if (rows.isEmpty()) throw new IllegalArgumentException("CSV is empty");
        List<String> header = rows.get(0).stream().map(h -> h.trim().toLowerCase(Locale.ROOT)).toList();
        int idC = header.indexOf("id"), qC = header.indexOf("question"), cC = header.indexOf("correctanswer");
        int[] oC = {header.indexOf("option1"), header.indexOf("option2"), header.indexOf("option3"), header.indexOf("option4")};
        if (qC < 0 || cC < 0 || oC[0] < 0 || oC[1] < 0 || oC[2] < 0 || oC[3] < 0)
            throw new IllegalArgumentException("CSV header must contain: question, option1, option2, option3, option4, correctAnswer (id optional)");
        List<RawQuestion> out = new ArrayList<>();
        for (int r = 1; r < rows.size(); r++) {
            List<String> row = rows.get(r);
            String src = "Row " + (r + 1);
            List<String> opts = new ArrayList<>();
            for (int c : oC) opts.add(cell(row, c));
            out.add(new RawQuestion(idC < 0 ? null : cell(row, idC), cell(row, qC), opts, cell(row, cC), src));
        }
        return out;
    }

    private static String cell(List<String> row, int i) { return i >= 0 && i < row.size() ? row.get(i) : ""; }
    private static String scalar(JsonNode n) { return n == null || n.isNull() || n.isContainerNode() ? null : n.asText(); }
    private static String firstLine(String s) { return s == null ? "" : s.split("\n")[0]; }
}
