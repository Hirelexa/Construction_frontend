/** Today's date in the browser's own timezone, as YYYY-MM-DD (the day a site manager is working). */
export const localDate = () => {
  const date = new Date()
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
