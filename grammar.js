const declarations = require('./grammar-declarations');
const expressions = require('./grammar-expressions');
const literals = require('./grammar-literals');
const operators = require('./grammar-operators');
const preprocessor = require('./grammar-preprocessor');
const types = require('./grammar-types');

module.exports = grammar({
  name: 'haxe',

  // See src/scanner.c. Order must match its TokenType enum.
  externals: ($) => [
    // `;`, or nothing at all straight after a `}` or an `#end`, which is
    // Haxe's own rule for when a semicolon may be left out.
    $._lookback_semicolon,
    // A `;` that ends a branch but not the statement: `if (a) b; else c;`.
    $._inner_semicolon,
    // A `}` that closes a block, so that the scanner knows it has passed one.
    $._closing_brace_token,
    $._closing_brace_unmarker,
    $._preprocessor_end,
    // `1.`: only the scanner can tell it from the start of `1...2`.
    $._trailing_dot_float,
    ],

  word: ($) => $.identifier,

  extras: ($) => [$.comment, /[\s\uFEFF\u2060\u200B\u00A0]/, $._closing_brace_unmarker],

  supertypes: ($) => [$.declaration],

  inline: ($) => [$._semicolon],

  conflicts: ($) => [
    [$._condition, $.comprehension_if],
    [$.enum_abstract_declaration, $._preprocessor_modifiers],
    [$._expression, $.map],
    [$.function_type], // AUTO
    [$.function_declaration, $.variable_declaration, $._preprocessor_modifiers], // AUTO
    [$.while_statement, $._comprehension_body], // AUTO
    [$.function_declaration, $.variable_declaration, $.structure_type_pair], // AUTO
    [$._preprocessor_operand, $.preprocessor_list], // AUTO
    [$.typedef_declaration, $.type], // AUTO
    [$.type_params, $._type_param_declaration], // AUTO
    [$.class_declaration, $.interface_declaration, $.typedef_declaration, $.enum_declaration, $.enum_abstract_declaration, $.abstract_declaration, $.function_declaration, $.variable_declaration, $._preprocessor_modifiers], // AUTO
    [$._keyword_expression, $.class_declaration, $.interface_declaration, $.typedef_declaration, $.enum_declaration, $.enum_abstract_declaration, $.abstract_declaration, $.function_declaration, $.variable_declaration, $._preprocessor_modifiers], // AUTO
    [$.for_statement, $._comprehension_body], // AUTO
    [$._keyword_expression, $.function_arg], // AUTO
    [$._keyword_expression, $.class_declaration, $.interface_declaration, $.typedef_declaration, $.enum_declaration, $.enum_abstract_declaration, $.abstract_declaration, $.function_declaration, $.variable_declaration], // AUTO
    [$._keyword_expression, $._modifier], // AUTO
    // `(a, b) -> c` is only told apart from `(a)` at the arrow.
    [$._primary_expression, $.function_arg],
    // `(a:Int)` in a type is a parenthesised type or an argument list.
    [$.type, $._function_type_arg],
    // `#if x a #end` guards statements or is itself an operand.
    [$._statement, $._preprocessor_operand],
    [$._keyword_expression, $._capture_pattern],
    [$._structure_class_body, $.structure_type, $._anonymous_members],
    [$.structure_type, $._anonymous_members],
    [$.case_statement],
  ],

  rules: {
    module: ($) => repeat($._statement),

    _statement: ($) =>
      choice(
        $.preprocessor_statement,
        $.import_statement,
        $.using_statement,
        $.package_statement,
        $.declaration,
        seq($._expression, $._semicolon),
        $.reserved_keyword,
      ),

    package_statement: ($) =>
      seq(
        'package',
        optional(field('name', seq(repeat(seq($.package_name, '.')), $.package_name))),
        $._semicolon,
      ),

    package_name: ($) => $._camelCaseIdentifier,
    type_name: ($) => $._pascalCaseIdentifier,
    _type_path: ($) =>
      seq(repeat(seq($.package_name, '.')), repeat(seq($.type_name, '.')), $.type_name),

    import_statement: ($) =>
      seq(
        'import',
        repeat(seq($.package_name, '.')),
        repeat(seq($.type_name, '.')),
        choice(
          '*',
          seq($.type_name, optional(seq('.', alias($._camelCaseIdentifier, $.identifier)))),
        ),
        optional(
          seq(
            choice('as', 'in'),
            choice($.type_name, alias($._camelCaseIdentifier, $.identifier)),
          ),
        ),
        $._semicolon,
      ),

    using_statement: ($) => seq('using', $._type_path, $._semicolon),

    ...expressions,
    ...operators,
    ...declarations,
    ...types,
    ...literals,
    ...preprocessor,

    _closing_brace: ($) => alias($._closing_brace_token, '}'),
    _semicolon: ($) => $._lookback_semicolon,

    comment: ($) => token(choice(seq('//', /.*/), seq('/*', /[^*]*\*+([^/*][^*]*\*+)*/, '/'))),
    // keywords reserved by the haxe compiler that are not currently used
    reserved_keyword: ($) => choice('operator'),
    identifier: ($) => /[a-zA-Z_][a-zA-Z0-9_]*/,
    _camelCaseIdentifier: ($) => /_*[a-z][a-zA-Z0-9_]*/,
    _pascalCaseIdentifier: ($) => /_*[A-Z][a-zA-Z0-9_]*/,
  },
});
