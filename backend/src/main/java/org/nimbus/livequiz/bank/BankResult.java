package org.nimbus.livequiz.bank;

import java.util.List;

public record BankResult(List<ParsedQuestion> questions, List<String> errors) {
    public boolean ok() { return errors.isEmpty() && !questions.isEmpty(); }
}
