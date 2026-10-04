import {
  Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  HeadingLevel, AlignmentType, WidthType, BorderStyle, ShadingType,
  Header, Footer, PageNumber, NumberFormat,
} from 'docx';

// Parse a markdown string into docx Paragraph objects.
// Handles: # headings, **bold**, *italic*, - bullets, blank lines.
function markdownToDocxParagraphs(md) {
  if (!md) return [new Paragraph({ text: 'No minutes recorded.', style: 'Normal' })];

  const paragraphs = [];

  for (const rawLine of md.split('\n')) {
    const line = rawLine.trimEnd();

    const headingMatch = line.match(/^(#{1,3})\s+(.*)/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const headingMap = { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 };
      paragraphs.push(new Paragraph({ text: headingMatch[2], heading: headingMap[level] }));
      continue;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)/);
    if (bulletMatch) {
      paragraphs.push(new Paragraph({ bullet: { level: 0 }, children: parseInlineRuns(bulletMatch[1]) }));
      continue;
    }

    if (line.trim() === '') {
      paragraphs.push(new Paragraph({ text: '' }));
      continue;
    }

    paragraphs.push(new Paragraph({ children: parseInlineRuns(line) }));
  }

  return paragraphs;
}

// Parse **bold**, *italic*, and plain text into TextRun objects.
function parseInlineRuns(text) {
  const runs = [];
  const pattern = /(\*\*(.+?)\*\*|\*(.+?)\*)/g;
  let lastIndex = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) runs.push(new TextRun({ text: text.slice(lastIndex, match.index) }));
    if (match[0].startsWith('**')) {
      runs.push(new TextRun({ text: match[2], bold: true }));
    } else {
      runs.push(new TextRun({ text: match[3], italics: true }));
    }
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) runs.push(new TextRun({ text: text.slice(lastIndex) }));
  return runs.length > 0 ? runs : [new TextRun({ text })];
}

// Build a well-formatted meeting minutes .docx buffer.
export async function buildMinutesDocx(meeting, invitees, uniName, actionItems = []) {
  const date = new Date(meeting.scheduled_at);
  const formattedDate = date.toLocaleDateString('en-GB', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const formattedTime = date.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  // Negative duration occurs when a meeting is manually completed without going through start→end
  // (ended_at = NOW() while scheduled_at is still a future date). Treat as not recorded.
  const rawDuration = meeting.ended_at
    ? Math.round((new Date(meeting.ended_at) - date) / 60000)
    : null;
  const duration = rawDuration !== null && rawDuration > 0 ? rawDuration : null;

  const manual    = meeting.manual_attendees || [];
  const present   = invitees.filter(i => i.attendance === 'present');
  const apologies = invitees.filter(i => i.attendance === 'apology');
  const absent    = invitees.filter(i => i.attendance === 'absent');

  const RECURRENCE_LABELS = { once: 'One-off', weekly: 'Weekly', biweekly: 'Fortnightly', triweekly: 'Every 3 weeks' };
  const ACCENT      = '1F3A5F';
  const LIGHT       = 'EEF2F7';
  const BORDER_NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const ROW_BORDER  = { style: BorderStyle.SINGLE, size: 4, color: 'E4E4E7' };

  function sectionHeader(text) {
    return new Paragraph({
      children: [new TextRun({ text: text.toUpperCase(), bold: true, size: 20, color: 'FFFFFF', font: 'Calibri' })],
      shading: { type: ShadingType.SOLID, color: ACCENT },
      spacing: { before: 240, after: 0 },
      indent: { left: 120, right: 120 },
    });
  }

  function metaRow(label, value, isLast = false) {
    const bottomBorder = isLast ? BORDER_NONE : ROW_BORDER;
    return new TableRow({
      children: [
        new TableCell({
          width: { size: 28, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.SOLID, color: LIGHT },
          borders: { top: BORDER_NONE, bottom: bottomBorder, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: label, bold: true, size: 20, font: 'Calibri', color: ACCENT })],
            indent: { left: 100 },
            spacing: { before: 80, after: 80 },
          })],
        }),
        new TableCell({
          width: { size: 72, type: WidthType.PERCENTAGE },
          borders: { top: BORDER_NONE, bottom: bottomBorder, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: value || '—', size: 20, font: 'Calibri' })],
            indent: { left: 100 },
            spacing: { before: 80, after: 80 },
          })],
        }),
      ],
    });
  }

  function attendanceTable(rows) {
    const STATUS_COLOR = { present: '166534', apology: '92400E', absent: '991B1B' };
    const STATUS_LABEL = { present: 'Present', apology: 'Apology', absent: 'Absent' };

    if (rows.length === 0) {
      return [new Paragraph({
        children: [new TextRun({ text: 'No attendance recorded.', size: 20, font: 'Calibri', italics: true, color: '71717A' })],
        indent: { left: 120 },
        spacing: { before: 80, after: 80 },
      })];
    }

    const headerRow = new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          width: { size: 70, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.SOLID, color: ACCENT },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: 'Name', bold: true, size: 18, font: 'Calibri', color: 'FFFFFF' })],
            indent: { left: 100 },
            spacing: { before: 60, after: 60 },
          })],
        }),
        new TableCell({
          width: { size: 30, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.SOLID, color: ACCENT },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
          children: [new Paragraph({
            children: [new TextRun({ text: 'Status', bold: true, size: 18, font: 'Calibri', color: 'FFFFFF' })],
            indent: { left: 100 },
            spacing: { before: 60, after: 60 },
          })],
        }),
      ],
    });

    const dataRows = rows.map((row, idx) => {
      const isLast = idx === rows.length - 1;
      const border = isLast ? BORDER_NONE : ROW_BORDER;
      const bg = idx % 2 === 0 ? 'FFFFFF' : 'F9FAFB';
      return new TableRow({
        children: [
          new TableCell({
            shading: { type: ShadingType.SOLID, color: bg },
            borders: { top: BORDER_NONE, bottom: border, left: BORDER_NONE, right: BORDER_NONE },
            children: [new Paragraph({
              children: [
                new TextRun({ text: row.name, size: 20, font: 'Calibri' }),
                ...(row.manual ? [new TextRun({ text: ' (manual)', size: 18, font: 'Calibri', italics: true, color: '71717A' })] : []),
              ],
              indent: { left: 100 },
              spacing: { before: 70, after: 70 },
            })],
          }),
          new TableCell({
            shading: { type: ShadingType.SOLID, color: bg },
            borders: { top: BORDER_NONE, bottom: border, left: BORDER_NONE, right: BORDER_NONE },
            children: [new Paragraph({
              children: [new TextRun({ text: STATUS_LABEL[row.status] || row.status, size: 20, font: 'Calibri', bold: true, color: STATUS_COLOR[row.status] || '52525B' })],
              indent: { left: 100 },
              spacing: { before: 70, after: 70 },
            })],
          }),
        ],
      });
    });

    return [new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE, insideH: BORDER_NONE, insideV: BORDER_NONE },
      rows: [headerRow, ...dataRows],
    })];
  }

  const allAttendanceRows = [
    ...present.map(i => ({ name: i.display_name || i.username, status: 'present', manual: false })),
    ...apologies.map(i => ({ name: i.display_name || i.username, status: 'apology', manual: false })),
    ...absent.map(i => ({ name: i.display_name || i.username, status: 'absent', manual: false })),
    ...manual.map(name => ({ name, status: 'present', manual: true })),
  ];

  const detailRows = [
    { label: 'Society', value: uniName },
    { label: 'Date', value: formattedDate },
    { label: 'Time', value: formattedTime },
    { label: 'Duration', value: duration ? `${duration} minutes` : 'Not recorded' },
    { label: 'Recurrence', value: RECURRENCE_LABELS[meeting.recurrence] || 'One-off' },
    { label: 'Chaired by', value: meeting.creator_name || meeting.creator_username || 'Unknown' },
    ...(meeting.voice_channel_id ? [{ label: 'Voice Channel', value: meeting.voice_channel_name || meeting.voice_channel_id }] : []),
    { label: 'Total invited', value: String(invitees.length + manual.length) },
    { label: 'Present', value: String(present.length + manual.length) },
    { label: 'Apologies', value: String(apologies.length) },
    { label: 'Absent', value: String(absent.length) },
  ];

  const doc = new Document({
    creator: "Sneaky's Esports Uni Hub",
    title: `${meeting.title} — Meeting Minutes`,
    description: `Official meeting minutes for ${uniName}`,
    styles: {
      paragraphStyles: [{ id: 'Normal', name: 'Normal', run: { font: 'Calibri', size: 22 } }],
    },
    sections: [{
      headers: {
        default: new Header({
          children: [new Paragraph({
            children: [
              new TextRun({ text: uniName, bold: true, font: 'Calibri', size: 20, color: ACCENT }),
              new TextRun({ text: '  |  Meeting Minutes', font: 'Calibri', size: 20, color: '71717A' }),
            ],
            border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: ACCENT } },
            spacing: { after: 100 },
          })],
        }),
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            children: [
              new TextRun({ text: "Generated by Sneaky's Esports Uni Hub  ·  ", font: 'Calibri', size: 18, color: '71717A' }),
              new TextRun({ text: new Date().toLocaleDateString('en-GB', { dateStyle: 'long' }), font: 'Calibri', size: 18, color: '71717A' }),
              new TextRun({ text: '  ·  Page ', font: 'Calibri', size: 18, color: '71717A' }),
              new TextRun({ children: [PageNumber.CURRENT], font: 'Calibri', size: 18, color: '71717A' }),
              new TextRun({ text: ' of ', font: 'Calibri', size: 18, color: '71717A' }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font: 'Calibri', size: 18, color: '71717A' }),
            ],
            alignment: AlignmentType.RIGHT,
            border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
            spacing: { before: 60 },
          })],
        }),
      },
      properties: { page: { pageNumbers: { start: 1, formatType: NumberFormat.DECIMAL } } },
      children: [
        new Paragraph({
          children: [new TextRun({ text: meeting.title, bold: true, size: 52, font: 'Calibri', color: ACCENT })],
          spacing: { before: 200, after: 80 },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Meeting Minutes', size: 28, font: 'Calibri', color: '71717A' })],
          spacing: { after: 40 },
        }),
        new Paragraph({
          children: [
            new TextRun({ text: uniName, size: 22, font: 'Calibri', color: '52525B', bold: true }),
            new TextRun({ text: `  ·  ${formattedDate} at ${formattedTime}`, size: 22, font: 'Calibri', color: '71717A' }),
          ],
          spacing: { after: 400 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
        }),

        sectionHeader('Meeting Details'),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE, insideH: BORDER_NONE, insideV: BORDER_NONE },
          rows: detailRows.map((row, idx) => metaRow(row.label, row.value, idx === detailRows.length - 1)),
        }),

        sectionHeader('Attendance'),
        new Paragraph({ text: '', spacing: { before: 80, after: 0 } }),
        ...attendanceTable(allAttendanceRows),

        sectionHeader('Minutes'),
        new Paragraph({ text: '', spacing: { before: 80, after: 0 } }),
        ...markdownToDocxParagraphs(meeting.notes),

        ...(actionItems.length > 0 ? [
          sectionHeader('Action Items'),
          new Paragraph({ text: '', spacing: { before: 80, after: 0 } }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE, insideH: BORDER_NONE, insideV: BORDER_NONE },
            rows: [
              new TableRow({
                tableHeader: true,
                children: [
                  new TableCell({
                    width: { size: 48, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.SOLID, color: ACCENT },
                    borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Action', bold: true, size: 18, font: 'Calibri', color: 'FFFFFF' })], indent: { left: 100 }, spacing: { before: 60, after: 60 } })],
                  }),
                  new TableCell({
                    width: { size: 28, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.SOLID, color: ACCENT },
                    borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Owner', bold: true, size: 18, font: 'Calibri', color: 'FFFFFF' })], indent: { left: 100 }, spacing: { before: 60, after: 60 } })],
                  }),
                  new TableCell({
                    width: { size: 24, type: WidthType.PERCENTAGE },
                    shading: { type: ShadingType.SOLID, color: ACCENT },
                    borders: { top: BORDER_NONE, bottom: BORDER_NONE, left: BORDER_NONE, right: BORDER_NONE },
                    children: [new Paragraph({ children: [new TextRun({ text: 'Due', bold: true, size: 18, font: 'Calibri', color: 'FFFFFF' })], indent: { left: 100 }, spacing: { before: 60, after: 60 } })],
                  }),
                ],
              }),
              ...actionItems.map((item, idx) => {
                const isLast = idx === actionItems.length - 1;
                const border = isLast ? BORDER_NONE : ROW_BORDER;
                const bg = idx % 2 === 0 ? 'FFFFFF' : 'F9FAFB';
                const STATUS_COLOR = { pending: '52525B', in_progress: '1D4ED8', completed: '166534', cancelled: '991B1B' };
                const dueStr = item.due_date ? new Date(item.due_date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—';
                const ownerStr = item.assigned_to_name || item.assigned_to_username || 'Unassigned';
                return new TableRow({
                  children: [
                    new TableCell({
                      shading: { type: ShadingType.SOLID, color: bg },
                      borders: { top: BORDER_NONE, bottom: border, left: BORDER_NONE, right: BORDER_NONE },
                      children: [new Paragraph({
                        children: [
                          new TextRun({ text: item.title, size: 20, font: 'Calibri', bold: item.status === 'completed', color: STATUS_COLOR[item.status] || '52525B' }),
                          ...(item.status === 'completed' ? [new TextRun({ text: ' ✓', size: 20, font: 'Calibri', color: '166534' })] : []),
                        ],
                        indent: { left: 100 },
                        spacing: { before: 70, after: 70 },
                      })],
                    }),
                    new TableCell({
                      shading: { type: ShadingType.SOLID, color: bg },
                      borders: { top: BORDER_NONE, bottom: border, left: BORDER_NONE, right: BORDER_NONE },
                      children: [new Paragraph({ children: [new TextRun({ text: ownerStr, size: 20, font: 'Calibri' })], indent: { left: 100 }, spacing: { before: 70, after: 70 } })],
                    }),
                    new TableCell({
                      shading: { type: ShadingType.SOLID, color: bg },
                      borders: { top: BORDER_NONE, bottom: border, left: BORDER_NONE, right: BORDER_NONE },
                      children: [new Paragraph({ children: [new TextRun({ text: dueStr, size: 20, font: 'Calibri' })], indent: { left: 100 }, spacing: { before: 70, after: 70 } })],
                    }),
                  ],
                });
              }),
            ],
          }),
        ] : []),

        new Paragraph({
          text: '',
          spacing: { before: 600 },
          border: { top: { style: BorderStyle.SINGLE, size: 4, color: 'D4D4D8' } },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Approved by: ____________________________', size: 20, font: 'Calibri', color: '52525B' })],
          spacing: { before: 200, after: 80 },
        }),
        new Paragraph({
          children: [new TextRun({ text: 'Date approved: ____________________________', size: 20, font: 'Calibri', color: '52525B' })],
        }),
      ],
    }],
  });

  return Packer.toBuffer(doc);
}
