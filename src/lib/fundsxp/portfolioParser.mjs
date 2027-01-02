import * as xlsx from 'xlsx';

/**
 * Parses an Excel portfolio file and extracts the fund data into a structured JSON array.
 * @param {Buffer} fileBuffer - The buffer of the Excel file.
 * @returns {Array} - Array of structured fund objects.
 */
export function parsePortfolioExcel(fileBuffer) {
  const wb = xlsx.read(fileBuffer, { type: 'buffer' });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const data = xlsx.utils.sheet_to_json(sheet, { header: 1 });
  
  const funds = [];
  
  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    if (!row || row.length === 0) continue;
    
    // Check if the first column is an index like "1." or "2.", or the second column is a string (Fund Name)
    const col0 = String(row[0] || '').trim();
    const col1 = String(row[1] || '').trim();
    
    if (col0.match(/^\d+\.?$/) && col1.length > 0) {
      const fundName = col1;
      const vintage = parseInt(row[3]) || new Date().getFullYear();
      const commitment = parseFloat(row[5]) || 0;
      const called = parseFloat(row[7]) || 0;
      const distributions = parseFloat(row[11]) || 0;
      const nav = parseFloat(row[13]) || 0;
      const unfunded = commitment - called;
      const calledPct = commitment > 0 ? (called / commitment) * 100 : 100;
      
      const currentYear = 2026;
      const yearsActive = Math.max(1, currentYear - vintage);
      const estimatedQuarterlyDistributions = distributions / (yearsActive * 4);
      
      funds.push({
        id: col0.replace('.', ''),
        name: fundName,
        vintage: vintage,
        commitment: commitment,
        called: called,
        calledPct: calledPct,
        distributions: distributions,
        estimatedQuarterlyDistributions: estimatedQuarterlyDistributions,
        nav: nav,
        unfunded: unfunded > 0 ? unfunded : 0
      });
    }
  }
  
  return funds;
}

function stripTags(s) {
  return String(s || '').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}

function parseCleanNumber(val, isMillionsCol = false) {
  if (val === undefined || val === null) return 0;
  const str = String(val).replace(/,/g, '').trim();
  const numMatch = str.match(/[-+]?[0-9]*\.?[0-9]+/);
  if (!numMatch) return 0;
  let num = parseFloat(numMatch[0]);
  if (/m\b|million/i.test(str)) {
    num *= 1000000;
  } else if (/b\b|billion/i.test(str)) {
    num *= 1000000000;
  } else if (/k\b|thousand/i.test(str)) {
    num *= 1000;
  } else if (isMillionsCol && num < 10000) {
    num *= 1000000;
  }
  return num;
}

function parsePercent(val) {
  if (val === undefined || val === null) return 0;
  const str = String(val).replace(/,/g, '').trim();
  const numMatch = str.match(/[-+]?[0-9]*\.?[0-9]+/);
  if (!numMatch) return 0;
  return parseFloat(numMatch[0]);
}

/**
 * Parses a Word .docx document HTML/text representation and extracts structured fund objects.
 * Handles table structures with headers like Fund, Cmt Amt, NAV, Sponsor, Strategy, Vintage, Called %, Dist %, Return %.
 * 
 * @param {string} htmlContent - HTML output from mammoth.convertToHtml
 * @param {string} rawTextContent - Raw text output from mammoth.extractRawText
 * @returns {Array} - Array of structured fund objects.
 */
export function parsePortfolioDocx(htmlContent, rawTextContent = '') {
  const funds = [];

  if (htmlContent) {
    const trMatches = htmlContent.match(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
    if (trMatches && trMatches.length >= 2) {
      const rawRows = trMatches.map(tr => {
        const cells = [];
        const tdMatches = tr.match(/<t[dh][^>]*>([\s\S]*?)<\/t[dh]>/gi);
        if (tdMatches) {
          for (const td of tdMatches) {
            cells.push(stripTags(td));
          }
        }
        return cells;
      });

      if (rawRows.length >= 2) {
        const headers = rawRows[0].map(h => h.toLowerCase());

        let idCol = -1;
        let nameCol = -1;
        let sponsorCol = -1;
        let strategyCol = -1;
        let vintageCol = -1;
        let cmtCol = -1;
        let navCol = -1;
        let calledCol = -1;
        let distCol = -1;
        let returnCol = -1;

        headers.forEach((h, idx) => {
          // Check 'called' before 'cmt' because 'Called (% of Cmt)' contains 'cmt'
          if (h.includes('called')) calledCol = idx;
          else if (h.includes('sponsor')) sponsorCol = idx;
          else if (h.includes('strategy')) strategyCol = idx;
          else if (h.includes('vintage') || h.includes('year')) vintageCol = idx;
          else if (h.includes('cmt') || h.includes('commitment')) cmtCol = idx;
          else if (h.includes('nav')) navCol = idx;
          else if (h.includes('dist')) distCol = idx;
          else if (h.includes('return') || h.includes('irr')) returnCol = idx;
          else if (h.includes('fund') && idCol === -1) idCol = idx;
          else if (h.includes('fund') && idCol !== -1 && nameCol === -1) nameCol = idx;
        });

        if (nameCol === -1 && idCol !== -1) {
          nameCol = idCol;
        }

        const cmtIsMillions = cmtCol !== -1 && /million|m\b/i.test(headers[cmtCol]);
        const navIsMillions = navCol !== -1 && /million|m\b/i.test(headers[navCol]);

        for (let i = 1; i < rawRows.length; i++) {
          const row = rawRows[i];
          if (!row || row.length < 3) continue;

          const idVal = idCol !== -1 ? (row[idCol] || `Fund ${i}`) : `Fund ${i}`;
          let nameVal = nameCol !== -1 ? (row[nameCol] || idVal) : idVal;
          if (nameVal !== idVal && !nameVal.toLowerCase().includes(idVal.toLowerCase())) {
            nameVal = `${idVal}: ${nameVal}`;
          }

          const sponsor = sponsorCol !== -1 ? (row[sponsorCol] || '') : '';
          const strategy = strategyCol !== -1 ? (row[strategyCol] || 'Buyout') : 'Buyout';
          const vintage = vintageCol !== -1 ? (parseInt(row[vintageCol]) || 2020) : 2020;
          const commitment = cmtCol !== -1 ? parseCleanNumber(row[cmtCol], cmtIsMillions) : 0;
          const nav = navCol !== -1 ? parseCleanNumber(row[navCol], navIsMillions) : 0;

          // Called % and called amount
          let calledPct = 100;
          let calledAmount = commitment;
          if (calledCol !== -1) {
            const calledRaw = row[calledCol];
            if (String(calledRaw).includes('%')) {
              calledPct = parsePercent(calledRaw);
              calledAmount = commitment > 0 ? (commitment * (calledPct / 100)) : 0;
            } else {
              calledAmount = parseCleanNumber(calledRaw, cmtIsMillions);
              calledPct = commitment > 0 ? (calledAmount / commitment) * 100 : 100;
            }
          }

          // Distributions
          let distRate = 0;
          let distributions = 0;
          let quarterlyDistributions = 0;
          if (distCol !== -1) {
            const distRaw = row[distCol];
            if (String(distRaw).includes('%')) {
              distRate = parsePercent(distRaw);
              distributions = nav * (distRate / 100);
              quarterlyDistributions = distributions / 4;
            } else {
              distributions = parseCleanNumber(distRaw, navIsMillions);
              quarterlyDistributions = distributions / 4;
              distRate = nav > 0 ? (distributions / nav) * 100 : 0;
            }
          }

          // Return
          const annualTotalReturn = returnCol !== -1 ? parsePercent(row[returnCol]) : 0;
          const unfunded = Math.max(0, commitment - calledAmount);

          funds.push({
            id: idVal,
            name: nameVal,
            sponsor,
            strategy,
            vintage,
            commitment,
            called: calledAmount,
            calledPct,
            distributions,
            annualDistRate: distRate,
            estimatedQuarterlyDistributions: quarterlyDistributions,
            nav,
            unfunded,
            annualTotalReturn
          });
        }
      }
    }
  }

  return funds;
}
