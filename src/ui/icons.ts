import { createElement, Download, Languages, Settings, Square, Upload, X } from "lucide"

export function icon(
  iconNode: typeof Languages,
  label: string,
): SVGElement {
  const svg = createElement(iconNode, {
    width: 19,
    height: 19,
    "stroke-width": 1.8,
    "aria-hidden": "true",
  })
  svg.dataset.label = label
  return svg
}

export { Download, Languages, Settings, Square, Upload, X }
