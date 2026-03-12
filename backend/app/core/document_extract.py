"""Extract plain text from PDF/DOCX and parse action items section."""
from __future__ import annotations

import re
from pathlib import Path


def extract_text_from_pdf(path: Path) -> str:
    try:
        from pypdf import PdfReader
    except ImportError:
        raise RuntimeError("pypdf is required for PDF: pip install pypdf") from None
    reader = PdfReader(str(path))
    parts = []
    for page in reader.pages:
        text = page.extract_text()
        if text:
            parts.append(text)
    return "\n".join(parts)


def extract_text_from_docx(path: Path) -> str:
    try:
        from docx import Document
    except ImportError:
        raise RuntimeError("python-docx is required for Word: pip install python-docx") from None
    doc = Document(str(path))
    parts = []
    for para in doc.paragraphs:
        if para.text.strip():
            parts.append(para.text)
    return "\n".join(parts)


def extract_text(path: Path, mime_type: str | None) -> str:
    """Extract plain text from a file. Supports .pdf and .docx."""
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".pdf" or (mime_type and "pdf" in mime_type):
        return extract_text_from_pdf(path)
    if suffix in (".docx", ".doc") or (mime_type and "word" in (mime_type or "")):
        if suffix == ".doc":
            raise ValueError("Only .docx is supported; please save as Word 2007+ (.docx)")
        return extract_text_from_docx(path)
    raise ValueError(f"Unsupported format: {suffix or mime_type}. Use .pdf or .docx.")


# Section headings that typically introduce action items (case-insensitive).
ACTION_SECTION_PATTERNS = [
    r"action\s*items?",
    r"action\s*list",
    r"next\s*steps",
    r"follow\s*up",
    r"to\s*do",
    r"tasks?",
    r"decisions?\s*and\s*actions",
    r"agreed\s*actions",
]


def _find_action_section_start(text: str) -> int | None:
    """Return index where action items section starts, or None."""
    text_lower = text.lower()
    best: int | None = None
    for pattern in ACTION_SECTION_PATTERNS:
        for m in re.finditer(pattern, text_lower, re.IGNORECASE):
            start = m.start()
            # Prefer as a heading: at start of line or after newline
            if start == 0 or text_lower[start - 1] == "\n":
                if best is None or start < best:
                    best = start
    return best


def _is_bullet_line(line: str) -> bool:
    stripped = line.strip()
    if not stripped:
        return False
    # Bullet: - * • · or number. or number)
    if re.match(r"^[\-\*•·]\s+", stripped):
        return True
    if re.match(r"^\d+[\.\)]\s+", stripped):
        return True
    return False


def parse_action_items(text: str) -> list[str]:
    """
    Find an "Action items" (or similar) section and return list of task descriptions.
    Falls back to bullet/numbered lines in the rest of the doc if no section found.
    """
    if not text or not text.strip():
        return []

    lines = text.split("\n")
    start_idx = _find_action_section_start(text)

    if start_idx is not None:
        # Find the line index for this position
        cum = 0
        section_start_line = 0
        for i, line in enumerate(lines):
            if cum <= start_idx < cum + len(line) + 1:
                section_start_line = i
                break
            cum += len(line) + 1
        # From that line onward, collect bullet/numbered lines until we hit a blank or new heading
        candidates = []
        for i in range(section_start_line, len(lines)):
            line = lines[i]
            if line.strip() and _is_bullet_line(line):
                # Strip bullet/number prefix for description
                desc = re.sub(r"^[\-\*•·]\s+", "", line.strip())
                desc = re.sub(r"^\d+[\.\)]\s+", "", desc)
                if desc:
                    candidates.append(desc)
            elif line.strip() and not _is_bullet_line(line):
                # Optional: treat a single non-bullet line after bullets as continuation
                if candidates and not re.match(r"^[A-Za-z].*:$", line.strip()):
                    candidates.append(line.strip())
            elif not line.strip() and candidates:
                # Blank line after bullets: end of section
                break
        if candidates:
            return candidates

    # Fallback: any bullet or numbered line in the whole document
    fallback = []
    for line in lines:
        if _is_bullet_line(line):
            desc = re.sub(r"^[\-\*•·]\s+", "", line.strip())
            desc = re.sub(r"^\d+[\.\)]\s+", "", desc)
            if desc and len(desc) > 2:
                fallback.append(desc)
    return fallback[:50]  # cap for safety
