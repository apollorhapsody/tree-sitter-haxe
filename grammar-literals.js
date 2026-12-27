// From: https://haxe.org/manual/expression-literals.html
const { commaSep, commaSep1 } = require('./utils');

const DIGITS = /[0-9][0-9_]*/;
const EXPONENT = /[eE][+-]?[0-9][0-9_]*/;
const SUFFIX = /_?[iuf][0-9]+/;

module.exports = {
  _literal: ($) =>
    choice(
      $.integer,
      $.float,
      $.string,
      $.regex,
      $.bool,
      $.null,
      $.array,
      $.map,
      $.object,
    ),

  integer: ($) =>
    token(
      seq(choice(DIGITS, /0x[a-fA-F0-9_]+/, /0b[01_]+/), optional(SUFFIX)),
    ),

  // At least one digit must follow the '.', so that `0...10` stays a range.
  float: ($) =>
    choice(
      $._trailing_dot_float,
      token(
        seq(
          choice(
            seq(optional(DIGITS), '.', DIGITS, optional(EXPONENT)),
            seq(DIGITS, EXPONENT),
          ),
          optional(SUFFIX),
        ),
      ),
    ),

  bool: ($) => choice('true', 'false'),
  null: ($) => 'null',

  // https://haxe.org/manual/std-regex.html
  regex: ($) => token(seq('~/', repeat(choice(/[^\\/\r\n]/, /\\./)), '/', /[a-z]*/)),

  // The contents are immediate tokens, so whitespace and `//` inside a string
  // are never taken for extras.
  string: ($) =>
    choice(
      seq(
        "'",
        repeat(
          choice(
            $.interpolation,
            $.escape_sequence,
            token.immediate(prec(1, /[^'\\$]+/)),
            token.immediate(prec(1, '$$')),
            token.immediate('$'),
          ),
        ),
        token.immediate("'"),
      ),
      token(seq('"', /([^"\\]|\\[\s\S])*/, '"')),
    ),

  interpolation: ($) =>
    choice(
      seq(token.immediate(prec(2, '${')), $._expression, '}'),
      // Only a name after the `$` makes it an interpolation; `'$'` is text.
      seq(token.immediate('$'), alias(token.immediate(prec(2, /[a-zA-Z_][a-zA-Z0-9_]*/)), $.identifier)),
    ),

  escape_sequence: ($) =>
    token.immediate(
      seq(
        '\\',
        choice(
          /[^xu0-7]/,
          /[0-7]{1,3}/,
          /x[0-9a-fA-F]{2}/,
          /u[0-9a-fA-F]{4}/,
          /u\{[0-9a-fA-F]+\}/,
        ),
      ),
    ),

  // https://haxe.org/manual/expression-array-declaration.html
  array: ($) =>
    seq('[', choice(commaSep(choice($._expression, $.preprocessor_list)), $._comprehension), ']'),

  // https://haxe.org/manual/expression-map-declaration.html
    map: ($) => prec.dynamic(1, seq('[', commaSep1(alias($._arrow_pair, $.pair)), ']')),

  // https://haxe.org/manual/expression-object-declaration.html
  object: ($) => seq('{', commaSep($.pair), $._closing_brace),
  pair: ($) => seq(choice($.identifier, $.string), ':', $._expression),
};
