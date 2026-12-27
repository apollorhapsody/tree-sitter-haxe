// Binary operators, loosest first. https://haxe.org/manual/expression-operators-precedence.html
//
// `binary_expression` and `unary_expression` are visible nodes. Hiding them kept
// chains flat, but then tree-sitter could not compile queries naming a field of
// an enclosing node: its analysis walks every hidden recursion.
const PREC = {
  KEYWORD: 0,
  ASSIGN: 1,
  PAIR: 2,
  TERNARY: 3,
  COALESCE: 4,
  OR: 5,
  AND: 6,
  RANGE: 7,
  COMPARE: 8,
  BITWISE: 9,
  SHIFT: 10,
  ADD: 11,
  MULTIPLY: 12,
  MODULO: 13,
  UNARY: 14,
  POSTFIX: 15,
  CALL: 16,
};

const ASSIGNMENT = ['=', '+=', '-=', '*=', '/=', '%=', '<<=', '>>=', '>>>=', '&=', '|=', '^=', '&&=', '||=', '??='];

const BINARY = [
  [PREC.COALESCE, ['??']],
  [PREC.OR, ['||']],
  [PREC.AND, ['&&']],
  [PREC.RANGE, ['...']],
  [PREC.COMPARE, ['==', '!=', '<', '<=', '>', '>=', 'is']],
  [PREC.BITWISE, ['&', '|', '^']],
  [PREC.SHIFT, ['<<', '>>', '>>>']],
  [PREC.ADD, ['+', '-']],
  [PREC.MULTIPLY, ['*', '/']],
  // Haxe binds `%` tighter than `*` and `/`.
  [PREC.MODULO, ['%']],
];

const operator = ($, choices) => alias(choice(...choices), $.operator);

module.exports = {
  binary_expression: ($) =>
    choice(
      prec.right(
        PREC.ASSIGN,
        seq($._expression, operator($, ASSIGNMENT), $._expression),
      ),
      ...BINARY.map(([level, choices]) =>
        prec.left(level, seq($._expression, operator($, choices), $._expression)),
      ),
    ),

  unary_expression: ($) =>
    choice(
      prec.right(PREC.UNARY, seq(operator($, ['~', '!', '-', '++', '--', '...']), $._expression)),
      prec.left(PREC.POSTFIX, seq($._expression, operator($, ['++', '--', '!']))),
    ),
};

Object.defineProperty(module.exports, 'PREC', { value: PREC, enumerable: false });
