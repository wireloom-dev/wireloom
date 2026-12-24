/*
 * The vocabulary of agent tools (ADR-0017): plain data that a browser, a server and a worker agree on.
 * The functions that use it are in `../tools`.
 */

/** Any value that survives JSON. */
export type JsonValue =
  string | number | boolean | null | readonly JsonValue[] | { readonly [key: string]: JsonValue | undefined };

/** The value types of the supported subset of JSON Schema. */
export type JsonSchemaType = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';

/**
 * The subset of JSON Schema (draft 2020-12) that the library writes and validates. A schema with
 * another keyword is refused when the command that carries it is registered.
 */
export type JsonSchema = Readonly<{
  /** The type of the value, or the types it may have. */
  type?: JsonSchemaType | readonly JsonSchemaType[];
  /** A short name for people. */
  title?: string;
  /** What the value means, written for a model. */
  description?: string;
  /** The value taken when the property is missing. */
  default?: JsonValue;
  /** The only values allowed. */
  enum?: readonly JsonValue[];
  /** The only value allowed. */
  const?: JsonValue;
  /** Exactly one of these schemas holds. */
  oneOf?: readonly JsonSchema[];
  /** At least one of these schemas holds. */
  anyOf?: readonly JsonSchema[];
  /** The properties of an object. */
  properties?: Readonly<Record<string, JsonSchema>>;
  /** The properties that must be there. */
  required?: readonly string[];
  /** Whether other properties are allowed, or the schema they must have. A tool input says `false`. */
  additionalProperties?: boolean | JsonSchema;
  /** The schema of every item of an array. */
  items?: JsonSchema;
  /** The least number of items. */
  minItems?: number;
  /** The largest number of items. */
  maxItems?: number;
  /** The least length of a string. */
  minLength?: number;
  /** The largest length of a string. */
  maxLength?: number;
  /** The least number, included. */
  minimum?: number;
  /** The largest number, included. */
  maximum?: number;
  /** The number the value is larger than. */
  exclusiveMinimum?: number;
  /** The number the value is smaller than. */
  exclusiveMaximum?: number;
}>;

/** One thing that is wrong with an input. */
export type FlowToolIssue = Readonly<{
  /** Where, as a JSON Pointer into the input; `''` is the input itself. */
  path: string;
  /** What is wrong, written for a model. */
  message: string;
}>;

/** The answer of a validator: the value with its defaults applied, or every issue found. */
export type ValidationResult<Value = unknown> =
  Readonly<{ ok: true; value: Value }> | Readonly<{ ok: false; issues: readonly FlowToolIssue[] }>;

/**
 * Why a tool call was refused.
 *
 * - `invalid-input`: the input does not match the schema. Nothing ran.
 * - `unknown-tool`: no exposed tool has that name.
 * - `unavailable`: the command cannot run now, or the flow or the call ended before the transaction.
 * - `rejected`: the confirmation, a guard or an option said no, or the input no longer fits the diagram.
 * - `failed`: something threw. The message is fixed; the error itself goes to the diagnostics.
 */
export type FlowToolErrorCode = 'invalid-input' | 'unknown-tool' | 'unavailable' | 'rejected' | 'failed';

/** What a refusal says. */
export type FlowToolError = Readonly<{
  code: FlowToolErrorCode;
  /** Written for a model. Holds no text of an exception. */
  message: string;
  /** The parts of the input that caused it, when they are known. */
  issues?: readonly FlowToolIssue[];
}>;

/** The answer of a call that did what it was asked. */
export type FlowToolSuccess<Result = unknown> = Readonly<{ ok: true; result: Result }>;

/** The answer of a call that did nothing. */
export type FlowToolRefusal = Readonly<{ ok: false; error: FlowToolError }>;

/** The answer of a tool call. Plain data, whatever happened. */
export type FlowToolResult<Result = unknown> = FlowToolSuccess<Result> | FlowToolRefusal;

/**
 * A name a protocol adapter may register. No dot: one of the protocols rejects it. The name of a
 * tool is the prefix and the command id with `.` written as `_`, at most 64 characters.
 */
export const flowToolNamePattern = /^[a-zA-Z0-9_-]{1,64}$/;
