package org.nimbus.livequiz.bank;

import static org.junit.jupiter.api.Assertions.*;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class QuestionBankParserTest {
    private static byte[] b(String s) { return s.getBytes(StandardCharsets.UTF_8); }

    @Test void validJsonSpecExample() {
        var r = QuestionBankParser.parse("q.json", b("""
            {"questions":[{"question":"What is the capital of India?",
            "options":["Mumbai","New Delhi","Hyderabad","Chennai"],"correctAnswer":"New Delhi"}]}"""));
        assertTrue(r.ok(), r.errors().toString());
        assertEquals(1, r.questions().get(0).correctIndex());
        assertEquals("q1", r.questions().get(0).externalId());
    }
    @Test void duplicateIdsRejected() {
        var r = QuestionBankParser.parse("q.json", b("""
            [{"id":"a","question":"x","options":["1","2","3","4"],"correctAnswer":"1"},
             {"id":"a","question":"y","options":["1","2","3","4"],"correctAnswer":"2"}]"""));
        assertFalse(r.ok());
        assertTrue(r.errors().get(0).contains("duplicate question ID"));
    }
    @Test void answerNotInOptionsRejected() {
        var r = QuestionBankParser.parse("q.json", b("""
            [{"question":"x","options":["1","2","3","4"],"correctAnswer":"9"}]"""));
        assertFalse(r.ok());
    }
    @Test void wrongOptionCountRejected() {
        var r = QuestionBankParser.parse("q.json", b("""
            [{"question":"x","options":["1","2","3"],"correctAnswer":"1"}]"""));
        assertFalse(r.ok());
    }
    @Test void malformedJsonRejected() {
        assertFalse(QuestionBankParser.parse("q.json", b("{not json")).ok());
    }
    @Test void csvWithQuotesAndCommas() {
        var r = QuestionBankParser.parse("q.csv", b(
            "id,question,option1,option2,option3,option4,correctAnswer\n"
          + "7,\"Pick, one\",\"a,b\",c,d,e,\"a,b\"\n"));
        assertTrue(r.ok(), r.errors().toString());
        assertEquals("Pick, one", r.questions().get(0).text());
        assertEquals(0, r.questions().get(0).correctIndex());
    }
    @Test void csvMissingHeaderRejected() {
        assertFalse(QuestionBankParser.parse("q.csv", b("a,b\n1,2\n")).ok());
    }
    @Test void unsupportedExtension() {
        assertFalse(QuestionBankParser.parse("q.xlsx", b("x")).ok());
    }
    @Test void invalidUtf8() {
        assertFalse(QuestionBankParser.parse("q.json", new byte[]{(byte) 0xC3, 0x28}).ok());
    }
}
