package org.nimbus.livequiz.bank;

import java.util.ArrayList;
import java.util.List;

/** Minimal RFC 4180 reader: quoted fields, escaped quotes (""), embedded commas and newlines. */
public final class CsvReader {
    private CsvReader() {}

    public static List<List<String>> read(String text) {
        List<List<String>> rows = new ArrayList<>();
        List<String> row = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        boolean inQuotes = false, fieldStarted = false;
        for (int i = 0; i < text.length(); i++) {
            char c = text.charAt(i);
            if (inQuotes) {
                if (c == '"') {
                    if (i + 1 < text.length() && text.charAt(i + 1) == '"') { cur.append('"'); i++; }
                    else inQuotes = false;
                } else cur.append(c);
            } else if (c == '"' && cur.length() == 0) { inQuotes = true; fieldStarted = true; }
            else if (c == ',') { row.add(cur.toString()); cur.setLength(0); fieldStarted = true; }
            else if (c == '\n' || c == '\r') {
                if (c == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                if (fieldStarted || cur.length() > 0 || !row.isEmpty()) { row.add(cur.toString()); rows.add(row); }
                row = new ArrayList<>(); cur.setLength(0); fieldStarted = false;
            } else { cur.append(c); fieldStarted = true; }
        }
        if (inQuotes) throw new IllegalArgumentException("Unterminated quoted field in CSV");
        if (fieldStarted || cur.length() > 0 || !row.isEmpty()) { row.add(cur.toString()); rows.add(row); }
        return rows;
    }
}
