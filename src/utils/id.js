let counter = 0

/** Short, collision-safe id for records the user creates on this device. */
export function uid(prefix = 'id') {
  counter = (counter + 1) % 1000
  return `${prefix}-${Date.now().toString(36)}-${counter.toString(36)}${Math.random()
    .toString(36)
    .slice(2, 6)}`
}
