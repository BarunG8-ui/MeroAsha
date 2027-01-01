const test = require("node:test");
const assert = require("node:assert/strict");

const parsePagination = require("../src/utils/pagination");

test("uses default page and limit", () => {
  assert.deepEqual(parsePagination({}), {
    page: 1,
    limit: 20,
    skip: 0,
  });
});

test("calculates skip correctly for page 2", () => {
  assert.deepEqual(parsePagination({ page: "2", limit: "10" }), {
    page: 2,
    limit: 10,
    skip: 10,
  });
});

test("calculates skip correctly for page 3", () => {
  assert.deepEqual(parsePagination({ page: "3", limit: "5" }), {
    page: 3,
    limit: 5,
    skip: 10,
  });
});

test("rejects page zero", () => {
  assert.ok(parsePagination({ page: "0", limit: "10" }).error);
});

test("rejects negative page", () => {
  assert.ok(parsePagination({ page: "-1", limit: "10" }).error);
});

test("rejects limit above 100", () => {
  assert.ok(parsePagination({ page: "1", limit: "101" }).error);
});

test("rejects zero limit", () => {
  assert.ok(parsePagination({ page: "1", limit: "0" }).error);
});

test("rejects non-numeric page", () => {
  assert.ok(parsePagination({ page: "abc", limit: "10" }).error);
});

test("rejects non-numeric limit", () => {
  assert.ok(parsePagination({ page: "1", limit: "abc" }).error);
});

test("returns null when optional pagination is omitted", () => {
  assert.equal(parsePagination({}, { optional: true }), null);
});

test("uses default limit when only page is supplied", () => {
  assert.deepEqual(parsePagination({ page: "2" }), {
    page: 2,
    limit: 20,
    skip: 20,
  });
});
