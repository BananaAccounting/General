// Copyright [2026] [Banana.ch SA - Lugano Switzerland]
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
//
//  http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// @id = ch.banana.app.balancesheet.gr1
// @api = 1.0
// @pubdate = 2026-12-20
// @publisher = Banana.ch SA
// @description = Balance sheet by Gr1 grouping (example)
// @task = app.command
// @doctype = 100.*;110.*;130.*
// @docproperties =
// @outputformat = none
// @inputdatasource = none
// @timeout = -1


/*
   EXAMPLE EXTENSION: BALANCE SHEET BY GROUPING
   --------------------------------------------
   Prints a balance sheet (one year, accounting period of the file)
   using the codes entered in the Gr1 column of the Accounts table.

   How it works:
   1. getReportStructure() describes the rows of the report (titles, groups, totals).
   2. loadBalances() calculates the balance of each group by adding up the accounts
      that have that code in the Gr1 column.
   3. calculateTotals() calculates the totals using the formulas in the "sum" property.
      The profit/loss for the year is a total: income minus expenses ("R;-C").
   4. printReport() creates the report and checks that assets = liabilities.

   To adapt the report to your own chart of accounts, just change
   getReportStructure() and, if needed, the GR_COLUMN setting.
*/


// Column of the Accounts table that contains the grouping codes
var GR_COLUMN = "Gr1";


/**
 * Report structure.
 *
 * - "id"          group code, to be entered in the Gr1 column of the accounts
 * - "type"        "title" = text only, "group" = sum of accounts, "total" = sum of other rows
 * - "bclass"      class of the group's accounts: 1 assets, 2 liabilities, 3 expenses, 4 income
 * - "indent"      indentation level in the printout (0, 1, 2, ...)
 * - "description" printed text
 * - "sum"         totals only: codes to add up, separated by ";"
 *                 a "-" sign before a code subtracts it (e.g. "R;-C")
 * - "print"       false = row used in calculations but not printed
 */
function getReportStructure() {
   var s = [];

   /* ASSETS */
   s.push({"id":"dA", "type":"title", "indent":"0", "description":"ASSETS"});
   s.push({"id":"A1", "type":"group", "indent":"1", "bclass":"1", "description":"Cash and cash equivalents"});
   s.push({"id":"A2", "type":"group", "indent":"1", "bclass":"1", "description":"Receivables"});
   s.push({"id":"A3", "type":"group", "indent":"1", "bclass":"1", "description":"Inventories"});
   s.push({"id":"A4", "type":"group", "indent":"1", "bclass":"1", "description":"Fixed assets"});
   s.push({"id":"A5", "type":"group", "indent":"1", "bclass":"1", "description":"Prepaid expenses and accrued income"});
   s.push({"id":"A",  "type":"total", "indent":"0", "description":"TOTAL ASSETS", "sum":"A1;A2;A3;A4;A5"});

   /* LIABILITIES AND EQUITY */
   s.push({"id":"dP",  "type":"title", "indent":"0", "description":"LIABILITIES AND EQUITY"});
   s.push({"id":"P1",  "type":"group", "indent":"1", "bclass":"2", "description":"Short-term liabilities"});
   s.push({"id":"P2",  "type":"group", "indent":"1", "bclass":"2", "description":"Long-term liabilities"});
   s.push({"id":"P3",  "type":"group", "indent":"1", "bclass":"2", "description":"Provisions"});
   s.push({"id":"P4",  "type":"group", "indent":"1", "bclass":"2", "description":"Accrued expenses and deferred income"});
   s.push({"id":"dPN", "type":"title", "indent":"1", "description":"Equity"});
   s.push({"id":"P5",  "type":"group", "indent":"2", "bclass":"2", "description":"Capital"});
   s.push({"id":"P6",  "type":"group", "indent":"2", "bclass":"2", "description":"Reserves"});
   s.push({"id":"P7",  "type":"total", "indent":"2", "description":"Profit/loss for the year (+/-)", "sum":"R;-C"});
   s.push({"id":"PN",  "type":"total", "indent":"1", "description":"Total equity", "sum":"P5;P6;P7"});
   s.push({"id":"P",   "type":"total", "indent":"0", "description":"TOTAL LIABILITIES AND EQUITY", "sum":"P1;P2;P3;P4;PN"});

   /* INCOME AND EXPENSES: used only to calculate the profit/loss (not printed) */
   s.push({"id":"R1", "type":"group", "bclass":"4", "description":"Sales and services revenue", "print":false});
   s.push({"id":"R2", "type":"group", "bclass":"4", "description":"Other income", "print":false});
   s.push({"id":"R",  "type":"total", "description":"Total income", "sum":"R1;R2", "print":false});
   s.push({"id":"C1", "type":"group", "bclass":"3", "description":"Materials and goods", "print":false});
   s.push({"id":"C2", "type":"group", "bclass":"3", "description":"Services", "print":false});
   s.push({"id":"C3", "type":"group", "bclass":"3", "description":"Personnel expenses", "print":false});
   s.push({"id":"C4", "type":"group", "bclass":"3", "description":"Depreciation", "print":false});
   s.push({"id":"C5", "type":"group", "bclass":"3", "description":"Other expenses", "print":false});
   s.push({"id":"C6", "type":"group", "bclass":"3", "description":"Taxes", "print":false});
   s.push({"id":"C",  "type":"total", "description":"Total expenses", "sum":"C1;C2;C3;C4;C5;C6", "print":false});

   return s;
}


/**
 * Main function, executed by Banana when the extension is run
 */
function exec(inData, options) {

   if (!Banana.document) {
      return "@Cancel";
   }

   var banDoc = Banana.document;
   var startDate = banDoc.startPeriod();
   var endDate = banDoc.endPeriod();

   var structure = getReportStructure();

   checkGroups(banDoc, structure);
   loadBalances(banDoc, structure, startDate, endDate);
   calculateTotals(banDoc, structure);

   var report = printReport(banDoc, structure, endDate);
   Banana.Report.preview(report, getStyleSheet());
}


/**************************************************************************************
 * CALCULATIONS
 **************************************************************************************/

/**
 * Calculates the balance of all rows of type "group"
 */
function loadBalances(banDoc, structure, startDate, endDate) {
   for (var i = 0; i < structure.length; i++) {
      var row = structure[i];
      if (row.type === "group") {
         row.amount = calculateGroupBalance(banDoc, row.id, row.bclass, startDate, endDate);
      }
   }
}

/**
 * Adds up the accounts (or categories) that have the code grCode in the Gr1 column.
 * The sign depends on the class (bclass), so that all amounts are positive
 * in their section (assets, liabilities, income, expenses).
 */
function calculateGroupBalance(banDoc, grCode, bClass, startDate, endDate) {

   // In income/expense accounting, income and expenses are in the Categories table
   var hasCategories = banDoc.table("Categories") ? true : false;
   var table = banDoc.table("Accounts");
   var codeColumn = "Account";
   if (hasCategories && (bClass === "3" || bClass === "4")) {
      table = banDoc.table("Categories");
      codeColumn = "Category";
   }

   var accounts = getAccountsForGroup(table, codeColumn, grCode);
   if (accounts.length === 0) {
      return "";
   }

   // Balances of the accounts in the period (e.g. "1000|1010|1020")
   var balance = banDoc.currentBalance(accounts.join("|"), startDate, endDate);

   if (bClass === "1") {
      return balance.balance;                                // assets
   }
   else if (bClass === "2") {
      return Banana.SDecimal.invert(balance.balance);        // liabilities
   }
   else if (bClass === "3") {                                 // expenses
      return hasCategories ? Banana.SDecimal.invert(balance.total) : balance.total;
   }
   else if (bClass === "4") {                                 // income
      return hasCategories ? balance.total : Banana.SDecimal.invert(balance.total);
   }
   return "";
}

/**
 * Returns the list of accounts that have grCode in the Gr1 column.
 * An account can have several codes separated by ";" (e.g. "A1;X5").
 */
function getAccountsForGroup(table, codeColumn, grCode) {
   var accounts = [];
   if (!table) {
      return accounts;
   }
   for (var i = 0; i < table.rowCount; i++) {
      var tRow = table.row(i);
      var account = tRow.value(codeColumn);
      if (!isAccount(account)) {
         continue;
      }
      var codes = splitCodes(tRow.value(GR_COLUMN));
      if (codes.indexOf(grCode) >= 0 && accounts.indexOf(account) < 0) {
         accounts.push(account);
      }
   }
   return accounts;
}

/**
 * Calculates all the totals
 */
function calculateTotals(banDoc, structure) {
   for (var i = 0; i < structure.length; i++) {
      if (structure[i].type === "total") {
         calculateTotal(banDoc, structure, structure[i]);
      }
   }
}

/**
 * Calculates a total by adding up the rows listed in "sum".
 * If a row is itself a total, it is calculated first (recursion).
 */
function calculateTotal(banDoc, structure, row) {
   if (row.calculated) {
      return row.amount;
   }
   row.calculated = true;

   var amount = "";
   var items = splitCodes(row.sum);
   for (var i = 0; i < items.length; i++) {
      var id = items[i];
      var negative = false;
      if (id.indexOf("-") === 0) {
         negative = true;
         id = id.substring(1);
      }

      var element = findRow(structure, id);
      if (!element) {
         banDoc.addMessage("The code '" + id + "' in the formula of total '" + row.id + "' does not exist in the structure.");
         continue;
      }

      var value = (element.type === "total") ? calculateTotal(banDoc, structure, element) : element.amount;
      if (!value) {
         continue;
      }
      if (negative) {
         value = Banana.SDecimal.invert(value);
      }
      amount = Banana.SDecimal.add(amount, value);
   }

   row.amount = amount;
   return amount;
}


/**************************************************************************************
 * CHECKS
 **************************************************************************************/

/**
 * Reports accounts without a Gr1 code and Gr1 codes that do not exist in the structure.
 * The messages appear in the Messages pane and on the account row.
 */
function checkGroups(banDoc, structure) {

   var validCodes = [];
   for (var i = 0; i < structure.length; i++) {
      if (structure[i].type === "group") {
         validCodes.push(structure[i].id);
      }
   }

   checkTable(banDoc.table("Accounts"), "Account", validCodes, true);
   checkTable(banDoc.table("Categories"), "Category", validCodes, false);
}

function checkTable(table, codeColumn, validCodes, isAccountsTable) {
   if (!table) {
      return;
   }
   for (var i = 0; i < table.rowCount; i++) {
      var tRow = table.row(i);
      var account = tRow.value(codeColumn);
      if (!isAccount(account)) {
         continue;
      }

      var codes = splitCodes(tRow.value(GR_COLUMN));
      if (codes.length === 0) {
         // In the Accounts table, only accounts with a class (BClass) are reported
         if (!isAccountsTable || tRow.value("BClass")) {
            tRow.addMessage("Account " + account + " has no code in the " + GR_COLUMN + " column and is not included in the report.");
         }
         continue;
      }

      for (var j = 0; j < codes.length; j++) {
         if (validCodes.indexOf(codes[j]) < 0) {
            tRow.addMessage("The code '" + codes[j] + "' in the " + GR_COLUMN + " column (account " + account + ") does not exist in the report structure.");
         }
      }
   }
}


/**************************************************************************************
 * PRINTING
 **************************************************************************************/

function printReport(banDoc, structure, endDate) {

   var report = Banana.Report.newReport("Balance sheet");

   // Header
   var company = banDoc.info("AccountingDataBase", "Company");
   if (company) {
      report.addParagraph(company, "company");
   }
   report.addParagraph("Balance sheet as at " + Banana.Converter.toLocaleDateFormat(endDate), "heading");
   report.addParagraph("(Amounts in " + banDoc.info("AccountingDataBase", "BasicCurrency") + ")", "currency");

   // Table: code, description, amount
   var table = report.addTable("table");
   table.addColumn("col-code");
   table.addColumn("col-description");
   table.addColumn("col-amount");

   for (var i = 0; i < structure.length; i++) {
      var row = structure[i];
      if (row.print === false) {
         continue;
      }

      var indent = "lvl" + (row.indent ? row.indent : "0");
      var tableRow;

      // Empty row before the main sections (ASSETS, LIABILITIES)
      if (row.type === "title" && row.indent === "0" && i > 0) {
         tableRow = table.addRow();
         tableRow.addCell(" ", "", 3);
      }

      tableRow = table.addRow();
      if (row.type === "title") {
         tableRow.addCell("", "", 1);
         tableRow.addCell(row.description, "title " + indent, 2);
      }
      else if (row.type === "group") {
         tableRow.addCell(row.id, "code", 1);
         tableRow.addCell(row.description, indent, 1);
         tableRow.addCell(formatAmount(row.amount), "amount", 1);
      }
      else if (row.type === "total") {
         tableRow.addCell("", "", 1);
         tableRow.addCell(row.description, "total-description " + indent, 1);
         tableRow.addCell(formatAmount(row.amount), "amount total-amount", 1);
      }
   }

   // Balance check: total assets = total liabilities and equity
   var totalAssets = findRow(structure, "A").amount || "0";
   var totalLiabilities = findRow(structure, "P").amount || "0";
   if (Banana.SDecimal.compare(totalAssets, totalLiabilities) !== 0) {
      report.addParagraph(" ", "");
      report.addParagraph("Warning: total assets (" + formatAmount(totalAssets) +
         ") differ from total liabilities and equity (" + formatAmount(totalLiabilities) +
         "). Check the codes in the " + GR_COLUMN + " column.", "error");
   }

   // Footer with page number
   report.getFooter().addClass("footer");
   report.getFooter().addText("- ", "");
   report.getFooter().addFieldPageNr();
   report.getFooter().addText(" -", "");

   return report;
}

function getStyleSheet() {
   var stylesheet = Banana.Report.newStyleSheet();
   stylesheet.addStyle("@page", "margin-top:10mm; margin-bottom:10mm; margin-left:15mm; margin-right:10mm");
   stylesheet.addStyle("body", "font-family:Helvetica; font-size:9pt");
   stylesheet.addStyle(".company", "font-size:8pt");
   stylesheet.addStyle(".heading", "font-size:12pt; font-weight:bold; margin-top:4mm");
   stylesheet.addStyle(".currency", "font-size:8pt; margin-bottom:3mm");
   stylesheet.addStyle(".table", "width:100%");
   stylesheet.addStyle(".col-code", "width:10%");
   stylesheet.addStyle(".col-description", "width:65%");
   stylesheet.addStyle(".col-amount", "width:25%");
   stylesheet.addStyle(".title", "font-weight:bold");
   stylesheet.addStyle(".code", "color:#555555");
   stylesheet.addStyle(".amount", "text-align:right");
   stylesheet.addStyle(".total-description", "font-weight:bold");
   stylesheet.addStyle(".total-amount", "font-weight:bold; border-top-style:solid; border-top-width:thin; border-top-color:black");
   stylesheet.addStyle(".lvl0", "padding-left:0px");
   stylesheet.addStyle(".lvl1", "padding-left:10px");
   stylesheet.addStyle(".lvl2", "padding-left:20px");
   stylesheet.addStyle(".lvl3", "padding-left:30px");
   stylesheet.addStyle(".error", "color:red; font-weight:bold");
   stylesheet.addStyle(".footer", "text-align:center; font-size:7pt");
   return stylesheet;
}


/**************************************************************************************
 * HELPER FUNCTIONS
 **************************************************************************************/

/** Returns the structure row with the given id */
function findRow(structure, id) {
   for (var i = 0; i < structure.length; i++) {
      if (structure[i].id === id) {
         return structure[i];
      }
   }
   return null;
}

/** Splits "A1;A2; A3" into ["A1","A2","A3"] */
function splitCodes(value) {
   var result = [];
   if (!value) {
      return result;
   }
   var parts = value.split(";");
   for (var i = 0; i < parts.length; i++) {
      var code = parts[i].trim();
      if (code) {
         result.push(code);
      }
   }
   return result;
}

/** true if it is a real account (excludes empty rows and cost centers/segments) */
function isAccount(account) {
   if (!account) {
      return false;
   }
   var first = account.charAt(0);
   return first !== "." && first !== "," && first !== ";" && first !== ":";
}

/** Formats an amount in the local format (e.g. 1'234.50) */
function formatAmount(amount) {
   return Banana.Converter.toLocaleNumberFormat(amount ? amount : "0");
}
