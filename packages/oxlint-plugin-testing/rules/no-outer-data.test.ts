import { RuleTester } from "oxlint/plugins-dev";
import { describe, it } from "vitest";

import rule from "./no-outer-data.ts";

RuleTester.describe = describe;
RuleTester.it = it;

const ruleTester = new RuleTester({
  languageOptions: { parserOptions: { lang: "ts" } },
});

ruleTester.run("no-outer-data", rule, {
  valid: [
    {
      name: "テストの中に書いた入力値と期待値は報告しない",
      code: `
import { expect, test } from "vitest";
test("通常会員は 10% 割引になる", () => {
  const input = { price: 1000, isPremium: false };
  expect(calculatePrice(input)).toBe(900);
});`,
    },
    {
      name: "node:test でテストの中に書いた入力値と期待値は報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
test("通常会員は 10% 割引になる", () => {
  assert.equal(calculatePrice({ price: 1000, isPremium: false }), 900);
});`,
    },
    {
      name: "import したデータは報告しない",
      code: `
import { expect, test } from "vitest";
import { defaultInput, expected } from "./fixtures";
test("通常会員は 10% 割引になる", () => {
  expect(calculatePrice(defaultInput)).toBe(expected);
});`,
    },
    {
      name: "外に置いたアロー関数のファクトリは報告しない",
      code: `
import { expect, test } from "vitest";
const createInput = (overrides) => ({ price: 1000, isPremium: false, ...overrides });
test("プレミアム会員は 20% 割引になる", () => {
  expect(calculatePrice(createInput({ isPremium: true }))).toBe(800);
});`,
    },
    {
      name: "外に置いた function 式のファクトリは報告しない",
      code: `
import { expect, test } from "vitest";
const createInput = function () {
  return { price: 1000 };
};
test("価格を返す", () => {
  expect(calculatePrice(createInput())).toBe(1000);
});`,
    },
    {
      name: "外に置いた関数宣言を引数に渡しても報告しない",
      code: `
import { expect, test } from "vitest";
function byPrice(a, b) {
  return a.price - b.price;
}
test("価格の順に並べる", () => {
  expect(sortItems([{ price: 2 }, { price: 1 }], byPrice)).toEqual([{ price: 1 }, { price: 2 }]);
});`,
    },
    {
      name: "外に置いたクラスは報告しない",
      code: `
import { expect, test } from "vitest";
class FakeClock {}
const FakeTimer = class {};
test("現在時刻を返す", () => {
  expect(now(new FakeClock(), FakeTimer)).toBe(0);
});`,
    },
    {
      name: "enum は報告しない",
      code: `
import { expect, test } from "vitest";
enum Status {
  Active = "active",
}
test("有効な状態を返す", () => {
  expect(getStatus()).toBe(Status.Active);
});`,
    },
    {
      name: "メソッド呼び出しの callee にある外の変数は報告しない",
      code: `
import { expect, test } from "vitest";
const service = new PriceService();
test("割引後の価格を返す", () => {
  expect(service.compute(1000)).toBe(900);
});`,
    },
    {
      name: "外の setupServer() の結果を callee にだけ使えば報告しない",
      code: `
import { expect, test } from "vitest";
const server = setupServer();
test("サーバーが起動する", () => {
  expect(server.listen()).toBe(true);
});`,
    },
    {
      name: "期待値の中の callee の位置にある外の変数は報告しない",
      code: `
import { expect, test } from "vitest";
const service = new PriceService();
test("割引後の価格は定価の計算と一致する", () => {
  expect(calculatePrice({ price: 1000 })).toBe(service.compute(1000));
});`,
    },
    {
      name: "JSX の要素名に使った外の変数は報告しない",
      languageOptions: { parserOptions: { lang: "tsx" } },
      code: `
import { expect, test } from "vitest";
const Styled = styled.div\`color: red;\`;
const Memo = memo(Label);
const Ui = { Card };
test("ラベルを描画する", () => {
  expect(render(<Styled><Memo /><Ui.Card /></Styled>)).toMatchSnapshot();
});`,
    },
    {
      name: "呼び出しの引数の中でも、callee の位置にある外の変数は報告しない",
      code: `
import { expect, test } from "vitest";
const service = new PriceService();
test("割引後の価格を整形する", () => {
  expect(format(service.compute(1000))).toBe("900");
});`,
    },
    {
      name: "assert.equal の第 3 引数（メッセージ）は報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const MESSAGE = "割引が効いていない";
test("割引後の価格を返す", () => {
  assert.equal(calculatePrice({ price: 1000 }), 900, MESSAGE);
});`,
    },
    {
      name: "assert.ok の第 2 引数（メッセージ）は報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const MESSAGE = "無効な入力と判定された";
test("有効な入力と判定する", () => {
  assert.ok(isValid({ price: 1000 }), MESSAGE);
});`,
    },
    {
      name: "assert(…) の第 2 引数（メッセージ）は報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const MESSAGE = "無効な入力と判定された";
test("有効な入力と判定する", () => {
  assert(isValid({ price: 1000 }), MESSAGE);
});`,
    },
    {
      name: "名前付き import の ok の第 2 引数（メッセージ）は報告しない",
      code: `
import { test } from "node:test";
import { ok } from "node:assert/strict";
const MESSAGE = "無効な入力と判定された";
test("有効な入力と判定する", () => {
  ok(isValid({ price: 1000 }), MESSAGE);
});`,
    },
    {
      name: "セットアップに渡すだけの外の変数は報告しない",
      code: `
import { expect, test } from "vitest";
const seed = { id: 1, name: "Alice" };
test("1 件ある", () => {
  insert(seed);
  expect(count()).toBe(1);
});`,
    },
    {
      name: "ログに出すだけの外の変数は報告しない",
      code: `
import { expect, test } from "vitest";
const label = "discount";
test("割引後の価格を返す", () => {
  console.log(label);
  expect(calculatePrice({ price: 1000 })).toBe(900);
});`,
    },
    {
      name: "typeof による型での参照は報告しない",
      code: `
import { expect, test } from "vitest";
const base = { price: 1000 };
test("価格を返す", () => {
  const input: typeof base = { price: 2000 };
  const price: typeof base.price = 2000;
  expect(calculatePrice(input)).toBe(price);
});`,
    },
    {
      name: "beforeEach の中の検証は報告しない",
      code: `
import { beforeEach, expect } from "vitest";
const input = { price: 1000 };
const expected = 900;
beforeEach(() => {
  expect(calculatePrice(input)).toBe(expected);
});`,
    },
    {
      name: "テスト関数の外の検証は報告しない",
      code: `
import assert from "node:assert/strict";
const input = { price: 1000 };
assert.equal(calculatePrice(input), 900);`,
    },
    {
      name: "test.each のインラインの表は報告しない",
      code: `
import { expect, test } from "vitest";
test.each([[1000, 900]])("%i は %i になる", (price, expected) => {
  expect(calculatePrice({ price })).toBe(expected);
});`,
    },
    {
      name: "test.each に渡した外の変数の表は報告しない",
      code: `
import { expect, test } from "vitest";
const cases = [[1000, 900]];
test.each(cases)("%i は %i になる", (price, expected) => {
  expect(calculatePrice({ price })).toBe(expected);
});`,
    },
    {
      name: "test.for の表は報告しない",
      code: `
import { expect, test } from "vitest";
const cases = [{ price: 1000, expected: 900 }];
test.for(cases)("$price は $expected になる", ({ price, expected }) => {
  expect(calculatePrice({ price })).toBe(expected);
});`,
    },
    {
      name: "describe.each の引数は報告しない",
      code: `
import { describe, expect, test } from "vitest";
describe.each([{ price: 1000, expected: 900 }])("$price", ({ price, expected }) => {
  test("割引後の価格を返す", () => {
    expect(calculatePrice({ price })).toBe(expected);
  });
});`,
    },
    {
      name: "for...of で回すテーブルの要素は報告しない",
      code: `
import { expect, test } from "vitest";
const cases = [{ price: 1000, expected: 900 }];
for (const c of cases) {
  test("割引後の価格を返す", () => {
    expect(calculatePrice(c.price)).toBe(c.expected);
  });
}`,
    },
    {
      name: "for...in で回すキーは報告しない",
      code: `
import { expect, test } from "vitest";
const prices = { regular: 900, premium: 800 };
for (const plan in prices) {
  test(plan, () => {
    expect(typeof calculatePrice(plan)).toBe("number");
  });
}`,
    },
    {
      name: "ローカルで定義した関数 test は、テストとして扱わない",
      code: `
import { expect } from "vitest";
function test(name, fn) {
  fn();
}
const input = { price: 1000 };
test("割引後の価格を返す", () => {
  expect(calculatePrice(input)).toBe(900);
});`,
    },
    {
      name: "vitest、node:test 以外から import した test は、テストとして扱わない",
      code: `
import { expect } from "vitest";
import { test } from "./my-test";
const input = { price: 1000 };
test("割引後の価格を返す", () => {
  expect(calculatePrice(input)).toBe(900);
});`,
    },
    {
      name: "vitest 以外から import した expect は、検証として扱わない",
      code: `
import { test } from "vitest";
import { expect } from "./my-expect";
const input = { price: 1000 };
test("割引後の価格を返す", () => {
  expect(calculatePrice(input)).toBe(900);
});`,
    },
    {
      name: "node:test の t.test のサブテストから外側のテストの変数を読んでも報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
test("割引", async (t) => {
  const input = { price: 1000 };
  await t.test("割引後の価格を返す", () => {
    assert.equal(calculatePrice(input), 900);
  });
});`,
    },
    {
      name: "node:test のネストした test から外側のテストの変数を読んでも報告しない",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
test("割引", async () => {
  const input = { price: 1000 };
  await test("割引後の価格を返す", () => {
    assert.equal(calculatePrice(input), 900);
  });
});`,
    },
  ],
  invalid: [
    {
      name: "damp.md の悪い例 1（node:test と assert）で、外の入力値をスプレッドでの利用も含めて報告する",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const defaultInput = { price: 1000, isPremium: false };
test("通常会員は 10% 割引になる", () => {
  assert.equal(calculatePrice(defaultInput), 900);
});
test("プレミアム会員は 20% 割引になる", () => {
  assert.equal(calculatePrice({ ...defaultInput, isPremium: true }), 800);
});`,
      errors: [
        {
          messageId: "outerInput",
          data: { name: "defaultInput" },
          line: 6,
          column: 30,
        },
        {
          messageId: "outerInput",
          data: { name: "defaultInput" },
          line: 9,
          column: 35,
        },
      ],
    },
    {
      name: "damp.md の悪い例 1（vitest と expect）で、外の入力値をスプレッドでの利用も含めて報告する",
      code: `
import { expect, test } from "vitest";
const defaultInput = { price: 1000, isPremium: false };
test("通常会員は 10% 割引になる", () => {
  expect(calculatePrice(defaultInput)).toBe(900);
});
test("プレミアム会員は 20% 割引になる", () => {
  expect(calculatePrice({ ...defaultInput, isPremium: true })).toBe(800);
});`,
      errors: [
        {
          messageId: "outerInput",
          data: { name: "defaultInput" },
          line: 5,
          column: 24,
        },
        {
          messageId: "outerInput",
          data: { name: "defaultInput" },
          line: 8,
          column: 29,
        },
      ],
    },
    {
      name: "外に置いた期待値を報告する",
      code: `
import { expect, test } from "vitest";
const expected = 900;
test("割引後の価格を返す", () => {
  expect(calculatePrice({ price: 1000 })).toBe(expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "テストの中の変数の初期値をたどって、入力値と期待値を報告する",
      code: `
import { expect, test } from "vitest";
const defaultInput = { price: 1000 };
const EXPECTED = 900;
test("割引後の価格を返す", () => {
  const result = calculateDiscount(defaultInput);
  const expected = EXPECTED;
  expect(result).toBe(expected);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "defaultInput" } },
        { messageId: "outerExpected", data: { name: "EXPECTED" } },
      ],
    },
    {
      name: "テストの中の変数を何段たどっても、入力値として報告する",
      code: `
import { expect, test } from "vitest";
const base = { price: 1000 };
const rate = 0.1;
test("割引後の価格を返す", () => {
  const input = { ...base, rate };
  const result = calculatePrice(input);
  expect(result).toBe(900);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "base" } },
        { messageId: "outerInput", data: { name: "rate" } },
      ],
    },
    {
      name: "外の createUser(...) の結果を入力値に使うと報告する",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const user = createUser({ role: "admin" });
test("管理者は記事を削除できる", () => {
  assert.equal(canDeleteArticle(user), true);
});`,
      errors: [{ messageId: "outerInput", data: { name: "user" } }],
    },
    {
      name: "実際の値の式そのものが外の変数なら入力値として報告する",
      code: `
import { expect, test } from "vitest";
const user = { name: " Alice " };
test("名前の空白を取り除く", () => {
  normalize(user);
  expect(user).toEqual({ name: "Alice" });
});`,
      errors: [
        {
          messageId: "outerInput",
          data: { name: "user" },
          line: 6,
          column: 9,
        },
      ],
    },
    {
      name: "実際の値の式では、メンバーアクセスや演算子のオペランドにある外の変数も入力値として報告する",
      code: `
import { expect, test } from "vitest";
const defaultInput = { price: 1000 };
const offset = 10;
test("価格を返す", () => {
  const total = calculatePrice({ price: 1000 });
  expect(defaultInput.price).toBe(1000);
  expect(total + offset).toBe(1010);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "defaultInput" } },
        { messageId: "outerInput", data: { name: "offset" } },
      ],
    },
    {
      name: "callee の中でも、呼び出しの引数にある外の変数は報告する",
      code: `
import { expect, test } from "vitest";
const items = [{ price: 1000 }];
test("合計を返す", () => {
  expect(createCart(items).total()).toBe(1000);
});`,
      errors: [{ messageId: "outerInput", data: { name: "items" } }],
    },
    {
      name: "期待値と入力値の両方に当たる参照は、期待値として 1 回だけ報告する",
      code: `
import { expect, test } from "vitest";
const price = 1000;
test("正規化済みの入力はそのまま返す", () => {
  const input = { price };
  expect(normalize(input)).toEqual(input);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "price" } }],
    },
    {
      name: "assert の名前付き import でも報告する",
      code: `
import { test } from "node:test";
import { equal } from "node:assert/strict";
const input = { price: 1000 };
const expected = 900;
test("割引後の価格を返す", () => {
  equal(calculatePrice(input), expected);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "input" } },
        { messageId: "outerExpected", data: { name: "expected" } },
      ],
    },
    {
      name: "assert(…) の呼び出しでも報告する",
      code: `
import { test } from "node:test";
import assert from "assert";
const input = { price: 1000 };
test("有効な入力と判定する", () => {
  assert(isValid(input));
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "namespace import の assert でも報告する",
      code: `
import { test } from "node:test";
import * as assert from "node:assert";
const expected = { price: 1000 };
test("入力を正規化する", () => {
  assert.deepStrictEqual(normalize({ price: "1000" }), expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "strict を別名で import した assert でも報告する",
      code: `
import { test } from "node:test";
import { strict as assert } from "node:assert";
const expected = 900;
test("割引後の価格を返す", () => {
  assert.equal(calculatePrice({ price: 1000 }), expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "expect.soft でも報告する",
      code: `
import { expect, test } from "vitest";
const input = { price: 1000 };
const expected = 900;
test("割引後の価格を返す", () => {
  expect.soft(calculatePrice(input)).toBe(expected);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "input" } },
        { messageId: "outerExpected", data: { name: "expected" } },
      ],
    },
    {
      name: "expect(…).not でも報告する",
      code: `
import { expect, test } from "vitest";
const input = { price: 1000 };
const unexpected = 1000;
test("割引される", () => {
  expect(calculatePrice(input)).not.toBe(unexpected);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "input" } },
        { messageId: "outerExpected", data: { name: "unexpected" } },
      ],
    },
    {
      name: "expect(…).resolves でも報告する",
      code: `
import { expect, test } from "vitest";
const id = 1;
const expected = { id: 1, name: "Alice" };
test("ユーザーを返す", async () => {
  await expect(fetchUser(id)).resolves.toEqual(expected);
});`,
      errors: [
        { messageId: "outerInput", data: { name: "id" } },
        { messageId: "outerExpected", data: { name: "expected" } },
      ],
    },
    {
      name: "別名で import した expect でも報告する",
      code: `
import { expect as check, test } from "vitest";
const expected = 900;
test("割引後の価格を返す", () => {
  check(calculatePrice({ price: 1000 })).toBe(expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "describe の中で宣言した変数を報告する",
      code: `
import { describe, expect, it } from "vitest";
describe("sum", () => {
  const input = [1, 2];
  it("合計を返す", () => {
    expect(sum(input)).toBe(3);
  });
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "beforeEach で代入した let を入力値に使うと報告する",
      code: `
import { beforeEach, expect, test } from "vitest";
let user;
beforeEach(() => {
  user = createUser({ role: "admin" });
});
test("管理者は記事を削除できる", () => {
  expect(canDeleteArticle(user)).toBe(true);
});`,
      errors: [{ messageId: "outerInput", data: { name: "user" } }],
    },
    {
      name: "as const の定数表を期待値に使うと報告する",
      code: `
import { expect, test } from "vitest";
const Status = { Active: "active" } as const;
test("有効な状態を返す", () => {
  expect(getStatus()).toBe(Status.Active);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "Status" } }],
    },
    {
      name: "x as Foo のように型を付けた入力値も報告する",
      code: `
import { expect, test } from "vitest";
const input = { price: 1000 };
test("割引後の価格を返す", () => {
  expect(calculatePrice(input as Input)).toBe(900);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "test.only のテストでも報告する",
      code: `
import { expect, it, test } from "vitest";
const input = 1;
test.only("計算する", () => {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "it.skip のテストでも報告する",
      code: `
import { expect, it, test } from "vitest";
const input = 1;
it.skip("計算する", () => {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "test.concurrent のテストでも報告する",
      code: `
import { expect, it, test } from "vitest";
const input = 1;
test.concurrent("計算する", async () => {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "test.skipIf(isCi) のテストでも報告する",
      code: `
import { expect, it, test } from "vitest";
const input = 1;
test.skipIf(isCi)("計算する", () => {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "test.each（配列）のテスト関数の中で外の値を使うと報告する",
      code: `
import { expect, test } from "vitest";
const rate = 0.1;
test.each([[1000, 900]])("%i は %i になる", (price, expected) => {
  expect(calculatePrice(price, rate)).toBe(expected);
});`,
      errors: [{ messageId: "outerInput", data: { name: "rate" } }],
    },
    {
      name: "test.each（タグ付きテンプレート）のテスト関数の中で外の値を使うと報告する",
      code: `
import { expect, test } from "vitest";
const rate = 0.1;
test.each\`
  price   | expected
  \${1000} | \${900}
\`("$price は $expected になる", ({ price, expected }) => {
  expect(calculatePrice(price, rate)).toBe(expected);
});`,
      errors: [{ messageId: "outerInput", data: { name: "rate" } }],
    },
    {
      name: "vitest の globals（import なし）の it と expect でも報告する",
      code: `
const input = { price: 1000 };
it("割引後の価格を返す", () => {
  expect(calculatePrice(input)).toBe(900);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "languageOptions.globals で宣言した it と expect でも報告する",
      languageOptions: { globals: { it: "readonly", expect: "readonly" } },
      code: `
const expected = 900;
it("割引後の価格を返す", () => {
  expect(calculatePrice({ price: 1000 })).toBe(expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "test を vitest から import し、expect をグローバルで使っても報告する",
      languageOptions: { globals: { expect: "readonly" } },
      code: `
import { test } from "vitest";
const expected = 900;
test("割引後の価格を返す", () => {
  expect(calculatePrice({ price: 1000 })).toBe(expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "別名で import した it でも報告する",
      code: `
import { expect, it as spec } from "vitest";
const input = 1;
spec("計算する", () => {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "node:test の default import の test でも報告する",
      code: `
import test from "node:test";
import assert from "node:assert/strict";
const expected = 1;
test("計算する", () => {
  assert.equal(calc(), expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "node:test で options を挟んだ test(name, { timeout }, fn) でも報告する",
      code: `
import { test } from "node:test";
import assert from "node:assert/strict";
const expected = 1;
test("計算する", { timeout: 10 }, () => {
  assert.equal(calc(), expected);
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "node:test の describe と it でも報告する",
      code: `
import { describe, it } from "node:test";
import assert from "node:assert/strict";
const expected = 900;
describe("calculatePrice", () => {
  it("割引後の価格を返す", () => {
    assert.equal(calculatePrice({ price: 1000 }), expected);
  });
});`,
      errors: [{ messageId: "outerExpected", data: { name: "expected" } }],
    },
    {
      name: "テストの中のコールバックにある検証でも報告する",
      code: `
import { expect, test } from "vitest";
const input = 1;
test("計算する", async () => {
  await run(() => {
    expect(calc(input)).toBe(1);
  });
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "function 式のテストでも報告する",
      code: `
import { expect, test } from "vitest";
const input = 1;
test("計算する", function () {
  expect(calc(input)).toBe(1);
});`,
      errors: [{ messageId: "outerInput", data: { name: "input" } }],
    },
    {
      name: "外の setupServer() の値を実際の値の呼び出しに渡すと報告する（受け入れる誤報告）",
      code: `
import { expect, test } from "vitest";
const server = setupServer();
test("200 を返す", async () => {
  expect((await fetch(server.url)).status).toBe(200);
});`,
      errors: [{ messageId: "outerInput", data: { name: "server" } }],
    },
  ],
});
