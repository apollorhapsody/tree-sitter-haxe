const { commaSep, commaSep1 } = require('./utils');
const builtins = require('./grammar-builtins');

// https://haxe.org/manual/types.html
module.exports = {
  type: ($) =>
    choice(
      $._named_type,
      $.function_type,
      $.structure_type,
      alias($._anonymous_members, $.structure_type),
      $.intersection_type,
      alias($._preprocessor_type, $.preprocessor_statement),
      seq('(', alias($.type, 'type'), ')'),
    ),

  _named_type: ($) =>
    prec.right(
      seq(
        choice(
          field('type_name', choice($.identifier, alias($._type_member, $.member_expression))),
          field('type_name', $.macro_identifier),
          field('built_in', alias($.builtin_type, $.identifier)),
        ),
        optional($.type_params),
      ),
    ),

  _type_member: ($) =>
    seq(
      field('object', choice($.identifier, alias($._type_member, $.member_expression))),
      '.',
      field('member', $.identifier),
    ),

  builtin_type: ($) => choice(...builtins),

  // Right-nested: `A->B->C` is `A->(B->C)`.
  function_type: ($) =>
    prec.right(
      1,
      choice(
        seq('(', commaSep($._function_type_arg), ')', '->', field('return_type', $.type)),
        seq(optional('?'), $.type, '->', field('return_type', $.type)),
      ),
    ),
  _function_type_arg: ($) =>
    seq(optional(choice('?', '...')), optional(seq($.identifier, ':')), $.type),

  intersection_type: ($) => prec.left(2, seq($.type, '&', $.type)),

  type_params: ($) => seq('<', commaSep1(choice($.type, $._constant_type_param)), '>'),
  // `Vec<3>`, `Url<"a.json">`: https://haxe.org/manual/type-system-generic-type-parameter-construction.html
  _constant_type_param: ($) => choice($.integer, $.float, $.string, $.array),

  // The parameters a declaration introduces, with constraints and defaults.
  _type_param_declarations: ($) => seq('<', commaSep1($._type_param_declaration), '>'),
  _type_param_declaration: ($) =>
    seq(
      repeat($.metadata),
      $.type,
      optional(seq(':', field('constraint', $.type))),
      optional(seq(alias('=', $.operator), field('default', $.type))),
    ),

  // `{ a:Int, ?b:String, > Base }`. The class-like notation is a `block`.
  structure_type: ($) =>
    seq(
      '{',
      commaSep(
        choice(alias($.structure_type_pair, $.pair), $._structure_extension),
      ),
      // Plain `}`: a body may follow a type, so no semicolon is implied here.
      '}',
    ),
  structure_type_pair: ($) =>
    seq(repeat($.metadata), optional('?'), $.identifier, ':', $.type),
  _structure_extension: ($) => seq('>', $.type),

  // Class-like notation in a type position: `{ var x:Int; function f():Void; }`.
  _anonymous_members: ($) =>
    seq('{', repeat(seq($._structure_extension, choice(',', ';'))), repeat1($._member), '}'),
};
