package org.nimbus.livequiz.bank;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public final class QuestionValidator {
    public static final int MAX_QUESTIONS = 200;
    public static final int MAX_TEXT = 500;
    public static final int MAX_OPTION = 200;
    public static final int MAX_ID = 64;
    private QuestionValidator() {}

    public static BankResult validate(List<RawQuestion> raw) {
        List<String> errors = new ArrayList<>();
        List<ParsedQuestion> out = new ArrayList<>();
        if (raw.isEmpty()) errors.add("File contains no questions");
        if (raw.size() > MAX_QUESTIONS) errors.add("Too many questions: " + raw.size() + " (max " + MAX_QUESTIONS + ")");
        Set<String> seen = new HashSet<>();
        int auto = 1;
        for (RawQuestion q : raw) {
            String where = q.source();
            String id = q.id() == null ? "" : q.id().trim();
            if (id.isEmpty()) {
                do { id = "q" + auto++; } while (seen.contains(id));
            }
            if (id.length() > MAX_ID) { errors.add(where + ": question ID longer than " + MAX_ID + " characters"); continue; }
            if (!seen.add(id)) { errors.add(where + ": duplicate question ID '" + id + "'"); continue; }
            String text = q.text() == null ? "" : q.text().trim();
            boolean bad = false;
            if (text.isEmpty()) { errors.add(where + ": question text is empty"); bad = true; }
            else if (text.length() > MAX_TEXT) { errors.add(where + ": question text longer than " + MAX_TEXT + " characters"); bad = true; }
            List<String> opts = new ArrayList<>();
            if (q.options() == null || q.options().size() != 4) {
                errors.add(where + ": exactly 4 options are required");
                bad = true;
            } else {
                Set<String> lower = new HashSet<>();
                for (String o : q.options()) {
                    String t = o == null ? "" : o.trim();
                    if (t.isEmpty()) { errors.add(where + ": an option is empty"); bad = true; break; }
                    if (t.length() > MAX_OPTION) { errors.add(where + ": an option is longer than " + MAX_OPTION + " characters"); bad = true; break; }
                    if (!lower.add(t.toLowerCase())) { errors.add(where + ": duplicate options"); bad = true; break; }
                    opts.add(t);
                }
            }
            int correct = -1;
            if (!bad) {
                String ca = q.correctAnswer() == null ? "" : q.correctAnswer().trim();
                if (ca.isEmpty()) { errors.add(where + ": correct answer is missing"); bad = true; }
                else {
                    for (int i = 0; i < opts.size(); i++) if (opts.get(i).equals(ca)) { correct = i; break; }
                    if (correct < 0) for (int i = 0; i < opts.size(); i++) if (opts.get(i).equalsIgnoreCase(ca)) { correct = i; break; }
                    if (correct < 0) { errors.add(where + ": correct answer '" + ca + "' does not match any option"); bad = true; }
                }
            }
            if (!bad) out.add(new ParsedQuestion(id, text, List.copyOf(opts), correct));
        }
        return new BankResult(out, errors);
    }
}
