const { commaSep1 } = require('./utils');

// Conditional compilation. https://haxe.org/manual/lf-condition-compilation.html
//
// The compiler drops the inactive branches before parsing; this grammar keeps
// every branch, each nested with the condition that guards it. That needs each
// branch to be complete on its own, so there is one variant per place a
// conditional may stand. All of them appear as `preprocessor_statement`,
// except the comma-separated ones, which are `preprocessor_list`.
const branches = ($, content) =>
  seq(
    '#if',
    field('condition', $._preprocessor_condition),
    content,
    repeat(
      seq(
        '#elseif',
        field('condition', $._preprocessor_condition),
        content,
      ),
    ),
    optional(seq('#else', content)),
    $._preprocessor_end,
  );

module.exports = {
  // Tighter than an expression: in `#if js (a)()` only `js` is the condition.
  // Conditions have their own grammar, in which `macro` is just a flag.
  _preprocessor_condition: ($) =>
    choice(
      $._preprocessor_flag,
      seq(alias('!', $.operator), $._preprocessor_condition),
      seq('(', $._preprocessor_expression, ')'),
    ),
  _preprocessor_flag: ($) =>
    choice(
      $.identifier,
      alias('macro', $.identifier),
      alias($._preprocessor_member, $.member_expression),
    ),
  _preprocessor_member: ($) => seq($.identifier, token.immediate('.'), $.identifier),
  _preprocessor_expression: ($) =>
    choice(
      $._preprocessor_condition,
      $.integer,
      $.float,
      $.string,
      alias($._preprocessor_call, $.call_expression),
      prec.left(
        seq(
          $._preprocessor_expression,
          alias(choice('&&', '||', '==', '!=', '<', '<=', '>', '>='), $.operator),
          $._preprocessor_expression,
        ),
      ),
    ),
  _preprocessor_call: ($) => seq($.identifier, '(', $.string, ')'),

  preprocessor_statement: ($) => choice(branches($, repeat($._statement)), $._preprocessor_error),
  _preprocessor_error: ($) =>
      prec.right(seq('#error', optional($.string), optional($._lookback_semicolon))),

  _preprocessor_members: ($) => branches($, repeat($._member)),
  _preprocessor_relations: ($) => branches($, repeat($._class_relation)),
  _preprocessor_cases: ($) => branches($, repeat($.case_statement)),
  _preprocessor_enum: ($) => branches($, repeat($.enum_constructor)),
  _preprocessor_modifiers: ($) => branches($, repeat1(choice($.metadata, $._modifier, 'enum'))),

    // `var b:#if js A #else B #end;`
    _preprocessor_type: ($) => branches($, $.type),

  // `x = #if js a #else b #end`
  _preprocessor_operand: ($) =>
    branches($, prec.dynamic(-1, seq($._expression, optional($._lookback_semicolon)))),

  // `f(a #if js, b #end)`, `[#if js a, b, #end c]`
  preprocessor_list: ($) => branches($, seq(optional(','), commaSep1($._expression))),
  _preprocessor_args: ($) => branches($, seq(optional(','), commaSep1($.function_arg))),
};
