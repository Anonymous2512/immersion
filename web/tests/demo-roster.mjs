// Writes a workbook of invented students for trying the app out: node tests/demo-roster.mjs out.xlsx
import ExcelJS from 'exceljs'
const names = ['ASHA MENON', 'RAVI KUMAR S', 'MEERA NAIR', 'ANIL DAS', 'KAVYA REDDY', 'JOSEPH MATHEW', 'SANA SHAIKH', 'VIKRAM SETHI', 'POOJA VENKATASUBRAMANIAN IYER', 'IMRAN ALI', 'DIVYA P', 'ROHAN GUPTA']
const book = new ExcelJS.Workbook()
const sheet = book.addWorksheet('Sheet1')
sheet.addRow(['Student ID', 'Verified Student Name', 'date of birth'])
names.forEach((name, i) => sheet.addRow([`2026DEMO${String(i + 1).padStart(3, '0')}`, name, i % 2 ? '05#09#1992' : 33852]))
await book.xlsx.writeFile(process.argv[2])
