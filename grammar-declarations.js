const { commaSep, commaSep1 } = require('./utils');

const type_params = ($) => optional(alias($._type_param_declarations, $.type_params));

module.exports = {
  declaration: ($) =>
    choice(
      $.interface_declaration,
      $.class_declaration,
      $.enum_abstract_declaration,
      $.abstract_declaration,
      $.enum_declaration,
      $.typedef_declaration,
      $.function_declaration,
      $.variable_declaration,
    ),

  _modifier: ($) =>
    choice(
      'macro',
      'abstract',
      'static',
      'public',
      'private',
      'extern',
      'inline',
      'overload',
      'override',
      'final',
      'dynamic',
      alias($._preprocessor_modifiers, $.preprocessor_statement),
    ),

  _prefix: ($) => repeat1(choice($.metadata, $._modifier)),

  class_declaration: ($) =>
    seq(
      optional($._prefix),
      'class',
      field('name', choice($.identifier, $.macro_identifier)),
      type_params($),
      repeat(choice($._class_relation, alias($._preprocessor_relations, $.preprocessor_statement))),
      field('body', alias($._member_block, $.block)),
    ),

  // `macro class Foo { ... }`, which takes no modifiers.
    _macro_class: ($) =>
      seq(
        'class',
        optional(field('name', choice($.identifier, $.macro_identifier))),
        type_params($),
        repeat($._class_relation),
        field('body', alias($._member_block, $.block)),
      ),

    _class_relation: ($) =>
    choice(
      seq('extends', field('super_class_name', $._type_path), optional($.type_params)),
      seq('implements', field('interface_name', $._type_path), optional($.type_params)),
    ),

  interface_declaration: ($) =>
    seq(
      optional($._prefix),
      'interface',
      field('name', $.identifier),
      type_params($),
      repeat(seq('extends', field('interface_name', $._type_path), optional($.type_params))),
      field('body', alias($._member_block, $.block)),
    ),

  _member_block: ($) => seq('{', repeat($._member), $._closing_brace),
  _member: ($) =>
    choice(
      $.function_declaration,
      $.variable_declaration,
      alias($._preprocessor_members, $.preprocessor_statement),
    ),

  typedef_declaration: ($) =>
    seq(
      optional($._prefix),
      'typedef',
      field('name', $.identifier),
      type_params($),
      '=',
      // Written directly, a structure is not wrapped in a `type` node.
      choice(
        prec.dynamic(2, alias($._structure_class_body, $.block)),
        prec.dynamic(1, $.structure_type),
        $.type,
      ),
      optional($._semicolon),
    ),

  // `typedef Point = { var x:Int; function bar():Void; }`
  _structure_class_body: ($) =>
    seq(
      '{',
      repeat(seq($._structure_extension, choice(',', ';'))),
      repeat1($._member),
      $._closing_brace,
    ),

  // enum Foo { VAL1; VAL2(x:Int); }
  enum_declaration: ($) =>
    seq(
      optional($._prefix),
      'enum',
      field('name', $.identifier),
      type_params($),
      field('body', alias($._enum_block, $.block)),
    ),
  _enum_block: ($) =>
    seq(
      '{',
      repeat(choice($.enum_constructor, alias($._preprocessor_enum, $.preprocessor_statement))),
      $._closing_brace,
    ),
  enum_constructor: ($) =>
    seq(
      repeat($.metadata),
      field('name', $.identifier),
      type_params($),
      optional($._function_arg_list),
      optional(seq(':', field('return_type', $.type))),
      $._semicolon,
    ),

  _abstract_relation: ($) =>
    choice(seq('from', field('from_type', $.type)), seq('to', field('to_type', $.type))),

  // enum abstract Foo(Int) from String to Int { var VAL = 0; }
  enum_abstract_declaration: ($) =>
    seq(
      optional($._prefix),
      'enum',
      'abstract',
      field('name', $.identifier),
      type_params($),
      optional(seq('(', field('underlying_type', $.type), ')')),
      repeat($._abstract_relation),
      field('body', alias($._member_block, $.block)),
    ),

  abstract_declaration: ($) =>
    seq(
      optional($._prefix),
      'abstract',
      field('name', $.identifier),
      type_params($),
      optional(seq('(', field('underlying_type', $.type), ')')),
      repeat($._abstract_relation),
      field('body', alias($._member_block, $.block)),
    ),

  // Preferred over a named $.function_expression at the start of a statement.
  function_declaration: ($) =>
    prec(
      1,
      seq(
        optional($._prefix),
        'function',
        field('name', choice($.identifier, $.macro_identifier, 'new')),
        type_params($),
        $._function_arg_list,
        optional(seq(':', field('return_type', $.type))),
        optional(
          field(
            'body',
            choice(alias($._empty_block, $.block), $._expression),
          ),
        ),
        $._semicolon,
      ),
    ),

  _function_arg_list: ($) =>
    seq('(', commaSep(choice($.function_arg, alias($._preprocessor_args, $.preprocessor_list))), ')'),
  function_arg: ($) =>
    seq(
      repeat($.metadata),
      optional(choice('?', '...')),
      field('name', choice($.identifier, $.macro_identifier)),
      optional('?'),
      optional(seq(':', field('type', $.type))),
      optional(seq('=', field('default', $._expression))),
    ),

  access_identifiers: ($) => seq('(', $._access_identifier, ',', $._access_identifier, ')'),
  _access_identifier: ($) =>
    choice('default', 'null', 'get', 'set', 'dynamic', 'never', $.identifier),

  variable_declaration: ($) =>
    prec(
      1,
      seq(
        optional($._prefix),
        choice('var', 'final'),
        commaSep1($._variable),
        $._semicolon,
      ),
    ),
  _variable: ($) =>
    prec(
      1,
      seq(
        optional('?'),
        field('name', choice($.identifier, $.macro_identifier)),
        optional($.access_identifiers),
        optional(seq(':', field('type', $.type))),
        optional(seq(alias('=', $.operator), $._expression)),
      ),
    ),
};
