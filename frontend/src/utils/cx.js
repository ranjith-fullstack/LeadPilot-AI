/**
 * Join conditional class names.
 * @param  {...(string | false | null | undefined)} values
 */
export function cx(...values) {
  return values.filter(Boolean).join(' ')
}
