import type { TransformFnParams } from 'class-transformer';

// strings arrive with spaces: "  Laptop " is validated and stored as "Laptop"
export const trim = ({ value }: TransformFnParams): unknown =>
  typeof value === 'string' ? value.trim() : value;

// an empty optional text field means "no value": "" and "   " become null
export const trimOrNull = ({ value }: TransformFnParams): unknown => {
  if (typeof value !== 'string') return value;
  const text = value.trim();
  return text === '' ? null : text;
};
