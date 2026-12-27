const { commaSep, commaSep1 } = require('./utils');
const { PREC } = require('./grammar-operators');

// Everything in Haxe is an expression: `return`, `throw`, `if`, `switch`,
// loops, `try`, blocks and local functions may all stand wherever a value may.
// https://haxe.org/manual/expression.html
//
// The `_`-prefixed rules are hidden, so grouping never adds nodes to the tree.

// An `if`/loop/`try`/function body. `{}` alone is ambiguous between an empty
// block and an empty object; in a body it is always the block.
const body = ($) => field('body', choice(alias($._empty_block, $.block), $._expression));

// Clauses that take their body greedily: `if (a) b + c` is `if (a) (b + c)`.
const greedy = (rule) => prec.right(PREC.KEYWORD, rule);

module.exports = {
  _expression: ($) =>
    choice(
      $._primary_expression,
      $.unary_expression,
      $.binary_expression,
      $.ternary_expression,
      alias($._arrow_pair, $.pair),
      $.arrow_function,
      $.function_expression,
      $.cast_expression,
      $._keyword_expression,
      $.switch_expression,
      $.conditional_statement,
      $.while_statement,
      $.do_while_statement,
      $.for_statement,
      $.try_statement,
      $.throw_statement,
      $.block,
    ),

  _primary_expression: ($) =>
    choice(
      $._literal,
      $.identifier,
      $.macro_identifier,
      'this',
      $.member_expression,
      $.subscript_expression,
      $.call_expression,
      $._parenthesized_expression,
      $.runtime_type_check_expression,
      $.type_trace_expression,
      alias($._safe_cast, $.cast_expression),
      alias($._preprocessor_operand, $.preprocessor_statement),
    ),

  _parenthesized_expression: ($) => seq('(', $._expression, ')'),

  runtime_type_check_expression: ($) =>
    seq('(', $._expression, ':', field('type', $.type), ')'),

  type_trace_expression: ($) => seq('$type', '(', $._expression, ')'),

  _safe_cast: ($) =>
    prec(1, seq('cast', '(', $._expression, ',', field('type', $.type), ')')),
  cast_expression: ($) => greedy(seq('cast', $._expression)),

  // Prefix keywords and metadata that apply to the expression after them.
  _keyword_expression: ($) =>
    choice(
      greedy(seq('return', optional($._expression))),
      greedy(seq('untyped', $._expression)),
      greedy(seq('inline', $._expression)),
      greedy(
        seq(
          'macro',
          choice($._expression, alias($._macro_class, $.class_declaration), seq(':', $.type)),
        ),
      ),
      greedy(seq($.metadata, $._expression)),
      // `case var x:` and `if ((var y = f()) != null)`
      greedy(
        seq(
          choice('var', 'final'),
          field('name', choice($.identifier, $.macro_identifier)),
          optional(seq(':', field('type', $.type))),
          optional(seq(alias('=', $.operator), $._expression)),
        ),
      ),
      'break',
      'continue',
    ),

  throw_statement: ($) => greedy(seq('throw', $._expression)),

  // https://haxe.org/manual/expression-ternary.html
  ternary_expression: ($) =>
    prec.right(
      PREC.TERNARY,
      seq(
        field('condition', $._expression),
        '?',
        field('consequence', $._expression),
        ':',
        field('alternative', $._expression),
      ),
    ),

  _arrow_pair: ($) => prec.right(PREC.PAIR, seq($._expression, '=>', $._expression)),

  // The '?.' token is atomic, so that `a ? .5 : b` and `a?.b` never compete.
  member_expression: ($) =>
    prec.left(
      PREC.CALL,
      seq(
        field('object', $._primary_expression),
        choice('.', alias('?.', $.operator)),
        field('member', choice($.identifier, $.macro_identifier, alias('new', $.identifier))),
      ),
    ),

  subscript_expression: ($) =>
    prec.left(PREC.CALL, seq($._primary_expression, '[', field('index', $._expression), ']')),

  call_expression: ($) =>
    choice(
      prec.left(
        PREC.CALL,
        seq(field('object', $._primary_expression), field('arguments_list', $._arg_list)),
      ),
      seq(
        'new',
        repeat(seq($.package_name, '.')),
        repeat(seq($.type_name, '.')),
        field('constructor', choice($.type_name, $.macro_identifier)),
        optional($.type_params),
        field('arguments_list', $._arg_list),
      ),
    ),

  _arg_list: ($) => seq('(', commaSep(choice($._expression, $.preprocessor_list)), ')'),

  // https://haxe.org/manual/expression-arrow-function.html
  arrow_function: ($) =>
    greedy(
      seq(
        choice(field('name', $.identifier), $._function_arg_list),
        '->',
        body($),
      ),
    ),

  function_expression: ($) =>
    greedy(
      seq(
        'function',
        optional(field('name', $.identifier)),
        optional($.type_params),
        $._function_arg_list,
        optional(seq(':', field('return_type', $.type))),
        body($),
      ),
    ),

  block: ($) => choice(seq('{', repeat1($._statement), $._closing_brace)),
  _empty_block: ($) => prec(1, seq('{', $._closing_brace)),

  conditional_statement: ($) =>
    greedy(
      seq(
        field('name', 'if'),
        field('arguments_list', $._condition),
        body($),
        optional($._else_clause),
      ),
    ),

  // `else if` is flat: its condition and body are siblings of the first ones.
  _else_clause: ($) =>
    choice(
      prec.right(
        1,
        seq(
          optional($._inner_semicolon),
          'else',
          'if',
          field('arguments_list', $._condition),
          body($),
          optional($._else_clause),
        ),
      ),
      greedy(seq(optional($._inner_semicolon), 'else', body($))),
    ),

  _condition: ($) => seq('(', $._expression, ')'),

  while_statement: ($) =>
    greedy(seq('while', '(', field('condition', $._expression), ')', body($))),

  do_while_statement: ($) =>
    seq(
      'do',
      body($),
      optional($._inner_semicolon),
      'while',
      '(',
      field('condition', $._expression),
      ')',
    ),

  _for_header: ($) =>
    seq(
      'for',
      '(',
      field('binding', choice($.identifier, alias($._binding_pair, $.pair))),
      'in',
      field('iterable', $._expression),
      ')',
    ),
  _binding_pair: ($) => seq($.identifier, '=>', $.identifier),

  for_statement: ($) => greedy(seq($._for_header, body($))),

  try_statement: ($) => greedy(seq('try', body($), repeat1($.catch_clause))),

  catch_clause: ($) =>
    greedy(
      seq(
        optional($._inner_semicolon),
        'catch',
        '(',
        field('name', $.identifier),
        optional(seq(':', field('type', $.type))),
        ')',
        body($),
      ),
    ),

  switch_expression: ($) =>
    seq('switch', field('subject', $._expression), alias($.switch_block, $.block)),

  switch_block: ($) =>
    seq(
      '{',
      repeat(choice($.case_statement, alias($._preprocessor_cases, $.preprocessor_statement))),
      $._closing_brace,
    ),

  case_statement: ($) =>
      seq(
        choice(
          seq(
            'case',
            commaSep1(field('pattern', choice($._expression, $._capture_pattern))),
            optional(field('guard', seq('if', $._condition))),
          ),
          'default',
        ),
        ':', repeat($._statement),
      ),

  // `case var x:`, where the colon ends the pattern rather than starting a type.
  _capture_pattern: ($) => prec.dynamic(1, seq('var', $.identifier)),

  // https://haxe.org/manual/lf-array-comprehension.html
  _comprehension: ($) =>
    choice($.comprehension_for, $.comprehension_while, $.comprehension_if),
  _comprehension_body: ($) => field('body', choice($._comprehension, $._expression)),
  // Each also reads as a loop or `if` expression in a one-element array, so the
  // comprehension is preferred where both parse.
  comprehension_for: ($) => prec.dynamic(2, prec.right(seq($._for_header, $._comprehension_body))),
  comprehension_while: ($) =>
    prec.dynamic(2, prec.right(seq('while', '(', field('condition', $._expression), ')', $._comprehension_body))),
  // A filter. An `if` with an `else` is an ordinary conditional.
  comprehension_if: ($) =>
    prec.dynamic(2, prec.right(seq('if', '(', field('condition', $._expression), ')', $._comprehension_body))),

  metadata: ($) =>
    prec.right(
      PREC.CALL,
      seq(
        choice('@', '@:'),
        field('name', alias($._metadata_name, $.identifier)),
        optional(seq(token.immediate('('), commaSep($._expression), ')')),
      ),
    ),
  _metadata_name: ($) => token.immediate(/[a-zA-Z_][a-zA-Z0-9_]*(\.[a-zA-Z_][a-zA-Z0-9_]*)*/),

  // Macro reification: `$name`, `$v{expr}`. https://haxe.org/manual/macro-reification-expression.html
  macro_identifier: ($) =>
    prec.right(
      choice(
          seq(/\$[a-zA-Z_][a-zA-Z0-9_]*/, optional(seq(token.immediate('{'), $._expression, '}'))),
          seq('${', $._expression, '}'),
        ),
    ),
};
