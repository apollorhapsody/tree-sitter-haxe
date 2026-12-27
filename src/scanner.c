#include "tree_sitter/alloc.h"
#include "tree_sitter/parser.h"

#include <string.h>

// Haxe lets a semicolon be left out when the token before it is a `}`, however
// deep that brace is nested: `var f = function() {}`, `return switch (x) {}`.
// A grammar cannot look back, so the scanner remembers whether the last token
// closed a brace. Every empty token it returns uses up that memory, so it can
// never return two without moving forward, even in error recovery, where every
// token is offered as valid. An `#end` counts too, since the branch before it may already
// hold the semicolon: `return #if js a; #else b; #end`.

enum TokenType {
    LOOKBACK_SEMICOLON,
    INNER_SEMICOLON,
    CLOSING_BRACE_TOKEN,
    CLOSING_BRACE_UNMARKER,
    PREPROCESSOR_END,
    TRAILING_DOT_FLOAT,
};

enum Previous { PREVIOUS_OTHER, PREVIOUS_BRACE, PREVIOUS_END };

void *tree_sitter_haxe_external_scanner_create(void) {
    return ts_calloc(1, sizeof(char));
}

void tree_sitter_haxe_external_scanner_destroy(void *payload) { ts_free(payload); }

unsigned tree_sitter_haxe_external_scanner_serialize(void *payload, char *buffer) {
    buffer[0] = *(char *)payload;
    return 1;
}

void tree_sitter_haxe_external_scanner_deserialize(void *payload, const char *buffer, unsigned length) {
    *(char *)payload = length > 0 ? buffer[0] : PREVIOUS_OTHER;
}

static bool is_whitespace(int32_t c) {
    return c == ' ' || c == '\n' || c == '\t' || c == '\r' || c == 0xFEFF || c == 0x2060 ||
           c == 0x200B || c == 0xA0;
}

static bool is_word(int32_t c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '_';
}

static void skip_whitespace(TSLexer *lexer, bool leading) {
    while (is_whitespace(lexer->lookahead)) lexer->advance(lexer, leading);
}

// Moves past whitespace and comments without making them part of the token.
// False when a `/` turned out to be an operator.
static bool peek_past_trivia(TSLexer *lexer) {
    for (;;) {
        skip_whitespace(lexer, false);
        if (lexer->lookahead != '/') return true;
        lexer->advance(lexer, false);
        if (lexer->lookahead == '/') {
            while (lexer->lookahead != '\n' && !lexer->eof(lexer)) lexer->advance(lexer, false);
        } else if (lexer->lookahead == '*') {
            lexer->advance(lexer, false);
            for (bool star = false; !lexer->eof(lexer); lexer->advance(lexer, false)) {
                if (star && lexer->lookahead == '/') {
                    lexer->advance(lexer, false);
                    break;
                }
                star = lexer->lookahead == '*';
            }
        } else {
            return false;
        }
    }
}

static void read_word(TSLexer *lexer, char *word, unsigned size) {
    unsigned length = 0;
    while (is_word(lexer->lookahead)) {
        if (length + 1 < size) word[length++] = (char)lexer->lookahead;
        lexer->advance(lexer, false);
    }
    word[length] = '\0';
}

static bool continues_statement(const char *word) {
    return strcmp(word, "else") == 0 || strcmp(word, "catch") == 0;
}

// Whether the next character carries on the expression a `}` or `#end` closed.
// `+` and `-` may open the next statement after a brace, so there they do not.
static bool continues_expression(int32_t c, char previous) {
    if (c == '\0') return false;
    if (strchr(".?=*%&|^<>,)]:", (int)c) != NULL) return true;
    return previous == PREVIOUS_END && (c == '+' || c == '-');
}

bool tree_sitter_haxe_external_scanner_scan(void *payload, TSLexer *lexer, const bool *valid_symbols) {
    char *previous = payload;
    char word[8];

    // Tokens below are either empty and sit right here, or call mark_end again.
    skip_whitespace(lexer, true);
    lexer->mark_end(lexer);
    int32_t next = lexer->lookahead;

    if (next == ';') {
        if (!valid_symbols[LOOKBACK_SEMICOLON] && !valid_symbols[INNER_SEMICOLON]) return false;
        lexer->advance(lexer, false);
        lexer->mark_end(lexer);
        *previous = PREVIOUS_OTHER;
        bool inner = !valid_symbols[LOOKBACK_SEMICOLON];
        if (!inner && valid_symbols[INNER_SEMICOLON] && peek_past_trivia(lexer)) {
            read_word(lexer, word, sizeof word);
            inner = continues_statement(word);
        }
        lexer->result_symbol = inner ? INNER_SEMICOLON : LOOKBACK_SEMICOLON;
        return true;
    }

    if (*previous != PREVIOUS_OTHER) {
        if (valid_symbols[LOOKBACK_SEMICOLON]) {
            bool trivia_only = peek_past_trivia(lexer);
            // The semicolon is there after all, behind a comment.
            if (trivia_only && lexer->lookahead == ';') return false;
            bool continues = !trivia_only || continues_expression(lexer->lookahead, *previous);
            if (!continues) {
                read_word(lexer, word, sizeof word);
                continues = continues_statement(word);
            }
            *previous = PREVIOUS_OTHER;
            lexer->result_symbol = continues ? CLOSING_BRACE_UNMARKER : LOOKBACK_SEMICOLON;
            return true;
        }
        if (next != '}' && next != '#' && valid_symbols[CLOSING_BRACE_UNMARKER]) {
            *previous = PREVIOUS_OTHER;
            lexer->result_symbol = CLOSING_BRACE_UNMARKER;
            return true;
        }
    }

    // `1.`, but not `1...2`, `1.5` or `1.toString()`.
    if (next >= '0' && next <= '9' && valid_symbols[TRAILING_DOT_FLOAT]) {
        while ((lexer->lookahead >= '0' && lexer->lookahead <= '9') || lexer->lookahead == '_') {
            lexer->advance(lexer, false);
        }
        if (lexer->lookahead != '.') return false;
        lexer->advance(lexer, false);
        if (lexer->lookahead == '.' || is_word(lexer->lookahead)) return false;
        lexer->mark_end(lexer);
        *previous = PREVIOUS_OTHER;
        lexer->result_symbol = TRAILING_DOT_FLOAT;
        return true;
    }

    if (next == '}' && valid_symbols[CLOSING_BRACE_TOKEN]) {
        lexer->advance(lexer, false);
        lexer->mark_end(lexer);
        *previous = PREVIOUS_BRACE;
        lexer->result_symbol = CLOSING_BRACE_TOKEN;
        return true;
    }

    if (next == '#' && valid_symbols[PREPROCESSOR_END]) {
        lexer->advance(lexer, false);
        read_word(lexer, word, sizeof word);
        if (strcmp(word, "end") != 0) return false;
        lexer->mark_end(lexer);
        *previous = PREVIOUS_END;
        lexer->result_symbol = PREPROCESSOR_END;
        return true;
    }

    return false;
}
