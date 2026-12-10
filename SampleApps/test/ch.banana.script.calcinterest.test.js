// Copyright [2026] [Banana.ch SA - Lugano Switzerland]
// 
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at
// 
//     http://www.apache.org/licenses/LICENSE-2.0
// 
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// @id = ch.banana.script.calcinterest.test
// @api = 1.0
// @pubdate = 2026-12-10
// @publisher = Banana.ch SA
// @description = <TEST ch.banana.script.calcinterest.js>
// @task = app.command
// @doctype = *.*
// @docproperties = 
// @outputformat = none
// @inputdataform = none
// @includejs = ../beta/ch.banana.script.calcinterest.js
// @timeout = -1



// Register test case to be executed
Test.registerTestCase(new CalcInterestTest());

// Here we define the class, the name of the class is not important
function CalcInterestTest() {

}

// This method will be called at the beginning of the test case
CalcInterestTest.prototype.initTestCase = function() {
    this.testLogger = Test.logger;
    this.progressBar = Banana.application.progressBar;

    this.fileNameList = [];
    this.fileNameList.push("file:script/../test/testcases/calcinterest.ac2");
    this.fileNameList.push("file:script/../test/testcases/calcinterest_ie.ac2");
    this.fileNameList.push("file:script/../test/testcases/calcinterest_multicurrency.ac2");
}

// This method will be called at the end of the test case
CalcInterestTest.prototype.cleanupTestCase = function() {
}

// This method will be called before every test method is executed
CalcInterestTest.prototype.init = function() {
}

// This method will be called after every test method is executed
CalcInterestTest.prototype.cleanup = function() {

}

// Calculation tests: results of each accounting file in a separate logger file
CalcInterestTest.prototype.testCalcInterest = function () {
    var parentLogger = this.testLogger;
    this.progressBar.start(this.fileNameList.length);

    for (var i = 0; i < this.fileNameList.length; i++) {
        var fileName = this.fileNameList[i];
        this.testLogger = parentLogger.newLogger(Banana.IO.fileCompleteBaseName(fileName));

        RunCalcInterestTest(this.testLogger, "Days per year 365", { daysYear: 365 }, fileName);
        RunCalcInterestTest(this.testLogger, "Days per year 360", { daysYear: 360 }, fileName);
        RunCalcInterestTest(this.testLogger, "Rates with 3 decimals",
            { interestRateDebit: 2.125, interestRateCredit: 0.875 }, fileName);
        RunCalcInterestTest(this.testLogger, "Round decimals 2",
            { interestRateDebit: 2.125, interestRateCredit: 0.875, roundDecimals: 2 }, fileName);

        // multi-currency file: also account 2120 in EUR (balances in the account currency)
        if (fileName.indexOf("calcinterest_multicurrency.ac2") >= 0) {
            RunCalcInterestTest(this.testLogger, "Account 2120 EUR - Days per year 365",
                { accountId: "2120", daysYear: 365 }, fileName);
            RunCalcInterestTest(this.testLogger, "Account 2120 EUR - Days per year 360",
                { accountId: "2120", daysYear: 360 }, fileName);
            RunCalcInterestTest(this.testLogger, "Account 2120 EUR - Rates with 3 decimals",
                { accountId: "2120", interestRateDebit: 2.125, interestRateCredit: 0.875 }, fileName);
            RunCalcInterestTest(this.testLogger, "Account 2120 EUR - Round decimals 2",
                { accountId: "2120", interestRateDebit: 2.125, interestRateCredit: 0.875, roundDecimals: 2 }, fileName);
        }

        // other periods and rates, account 1001
        RunCalcInterestTest(this.testLogger, "Period 15.03.2024 - 30.09.2024",
            { startDate: "2024-03-15", endDate: "2024-09-30" }, fileName);
        RunCalcInterestTest(this.testLogger, "Period ending on a movement date 01.01.2024 - 01.08.2024",
            { endDate: "2024-08-01" }, fileName);
        RunCalcInterestTest(this.testLogger, "One day 01.09.2024",
            { startDate: "2024-09-01", endDate: "2024-09-01" }, fileName);
        RunCalcInterestTest(this.testLogger, "Rates 0%",
            { interestRateDebit: 0, interestRateCredit: 0 }, fileName);

        this.testLogger.close();
        if (!this.progressBar.step())
            break;
    }

    this.progressBar.finish();
    this.testLogger = parentLogger;
}

// The numbers of the four quarters must add up to the numbers of the whole year:
// each period counts from the start date to the end date included, without gaps or overlaps.
// No logging, only assertions.
CalcInterestTest.prototype.testQuarters = function () {
    var banDoc = Banana.application.openDocument(this.fileNameList[0]);
    Test.assert(banDoc, "Banana document " + this.fileNameList[0] + " not found");
    if (!banDoc)
        return;
    var periods = [["2024-01-01", "2024-03-31"], ["2024-04-01", "2024-06-30"],
        ["2024-07-01", "2024-09-30"], ["2024-10-01", "2024-12-31"]];
    var params = InitParameters(banDoc);
    params.accountId = "1001";
    params.interestRateDebit = 5;
    params.interestRateCredit = 1;
    params.startDate = "2024-01-01";
    params.endDate = "2024-12-31";
    var year = CalcInterest(banDoc, params);
    var sumDebit = 0;
    var sumCredit = 0;
    for (var i = 0; i < periods.length; i++) {
        params.startDate = periods[i][0];
        params.endDate = periods[i][1];
        var quarter = CalcInterest(banDoc, params);
        sumDebit += quarter.daysNumberTotalDebit;
        sumCredit += quarter.daysNumberTotalCredit;
    }
    Test.assertIsEqual(sumDebit, year.daysNumberTotalDebit);
    Test.assertIsEqual(sumCredit, year.daysNumberTotalCredit);
}

// Replicates the days formula of CalcInterest() on intervals crossing the DST changes
// (Europe 2026: 29 March and 25 October). Expected values are the calendar days.
// No logging: only assertions, so the results are the same for both versions.
CalcInterestTest.prototype.testDaysAcrossDst = function () {
    var cases = [
        ["2026-03-01", "2026-04-01", 31],
        ["2026-03-28", "2026-03-30", 2],
        ["2026-10-01", "2026-11-01", 31],
        ["2026-10-24", "2026-10-26", 2],
        ["2026-01-01", "2027-01-01", 365]
    ];
    for (var i = 0; i < cases.length; i++) {
        var d1 = Banana.Converter.toDate(cases[i][0]);
        var d2 = Banana.Converter.toDate(cases[i][1]);
        var t1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
        var t2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
        var days = (t2 - t1) / (24 * 3600 * 1000);
        Test.assertIsEqual(days, cases[i][2]);
    }
}

// ParseRate, FormatRate and GetRoundDecimals exist only in the new version:
// in the previous version the test is skipped. No logging, only assertions.
CalcInterestTest.prototype.testParseRate = function () {
    if (typeof ParseRate !== "function")
        return;
    Test.assertIsEqual(ParseRate("2.5"), 2.5);
    Test.assertIsEqual(ParseRate("2,5"), 2.5);
    Test.assertIsEqual(ParseRate(" 3 "), 3);
    Test.assertIsEqual(ParseRate(2.5), 2.5);
    Test.assertIsEqual(ParseRate(""), 0);
    Test.assertIsEqual(ParseRate(null), 0);
    // limits
    Test.assertIsEqual(ParseRate("0"), 0);
    Test.assertIsEqual(ParseRate("100"), 100);
    Test.assertIsEqual(ParseRate("100.0004"), 100);
    Test.assertIsEqual(ParseRate("100.001"), null);
    Test.assertIsEqual(ParseRate("-1"), null);
    // rounding to 3 decimals
    Test.assertIsEqual(ParseRate("2,12345"), 2.123);
    Test.assertIsEqual(ParseRate("1.0005"), 1.001);
    Test.assertIsEqual(ParseRate("1.0004"), 1);
    // invalid formats
    Test.assertIsEqual(ParseRate("abc"), null);
    Test.assertIsEqual(ParseRate("1e2"), null);
    Test.assertIsEqual(ParseRate("1,000.5"), null);
    Test.assertIsEqual(ParseRate("1'000"), null);
}

CalcInterestTest.prototype.testFormatRate = function () {
    if (typeof FormatRate !== "function")
        return;
    Test.assertIsEqual(FormatRate(0), "0.00");
    Test.assertIsEqual(FormatRate(2.5), "2.50");
    Test.assertIsEqual(FormatRate(2.125), "2.125");
    Test.assertIsEqual(FormatRate(100), "100.00");
    Test.assertIsEqual(FormatRate(null), "0.00");
}

// invalid decimals -> default 3
CalcInterestTest.prototype.testGetRoundDecimals = function () {
    if (typeof GetRoundDecimals !== "function")
        return;
    Test.assertIsEqual(GetRoundDecimals("2"), 2);
    Test.assertIsEqual(GetRoundDecimals(0), 0);
    Test.assertIsEqual(GetRoundDecimals("10"), 10);
    Test.assertIsEqual(GetRoundDecimals("-4"), 3);
    Test.assertIsEqual(GetRoundDecimals("11"), 3);
    Test.assertIsEqual(GetRoundDecimals("2.5"), 3);
    Test.assertIsEqual(GetRoundDecimals("abc"), 3);
    Test.assertIsEqual(GetRoundDecimals(""), 3);
}

// GetBalanceSheetAccounts and ConvertParam(param, accounts) exist only in the new version.
// No logging, only assertions.
CalcInterestTest.prototype.testBalanceSheetAccounts = function () {
    if (typeof GetBalanceSheetAccounts !== "function")
        return;
    var file1 = "file:script/../test/testcases/calcinterest.ac2";
    var banDoc = Banana.application.openDocument(file1);
    Test.assert(banDoc, "Banana document " + file1 + " not found");
    if (!banDoc)
        return;

    var accounts = GetBalanceSheetAccounts(banDoc);
    Test.assert(accounts.length > 0, "no balance sheet accounts found");
    var found1001 = false;
    for (var i = 0; i < accounts.length; i++) {
        var row = banDoc.table("Accounts").findRowByValue("Account", accounts[i].id);
        var bClass = String(row.value("BClass"));
        Test.assert(bClass === "1" || bClass === "2", "account " + accounts[i].id + " has BClass " + bClass);
        Test.assertIsEqual(accounts[i].text, accounts[i].id + " - " + row.value("Description"));
        if (accounts[i].id == "1001")
            found1001 = true;
    }
    Test.assert(found1001, "account 1001 not in the list");

    // income/expenses: accounts of the Accounts table, categories excluded
    var fileIE = "file:script/../test/testcases/calcinterest_ie.ac2";
    var banDocIE = Banana.application.openDocument(fileIE);
    Test.assert(banDocIE, "Banana document " + fileIE + " not found");
    if (!banDocIE)
        return;
    var accountsIE = GetBalanceSheetAccounts(banDocIE);
    var idsIE = [];
    for (var j = 0; j < accountsIE.length; j++)
        idsIE.push(accountsIE[j].id);
    Test.assert(idsIE.indexOf("1001") >= 0, "income/expenses: account 1001 not in the list");
    Test.assert(idsIE.indexOf("2120") >= 0, "income/expenses: account 2120 not in the list");
    Test.assert(idsIE.indexOf("3000") < 0 && idsIE.indexOf("6000") < 0, "income/expenses: categories in the list");
}

CalcInterestTest.prototype.testConvertParamAccount = function () {
    if (typeof GetBalanceSheetAccounts !== "function")
        return;
    var accounts = [
        { id: "1000", text: "1000 - Cash" },
        { id: "1020", text: "1020 - Bank - CHF" }
    ];
    var param = { accountId: "1020", interestRateDebit: 0, interestRateCredit: 0, daysYear: 365, roundDecimals: 3 };
    var item = ConvertParam(param, accounts).data[0];
    Test.assertIsEqual(item.type, "combobox");
    Test.assertIsEqual(item.items.length, 2);
    Test.assertIsEqual(item.value, "1020 - Bank - CHF");

    // selected text is mapped back to the account id
    item.value = "1000 - Cash";
    item.readValue();
    Test.assertIsEqual(param.accountId, "1000");

    // saved account not in the list -> empty selection
    param.accountId = "9999";
    Test.assertIsEqual(ConvertParam(param, accounts).data[0].value, "");
}

// Global helper (not a prototype method, so the framework does not run it as a test)
// fileName: full path of the accounting file
function RunCalcInterestTest(testLogger, sectionName, settings, fileName) {

    var banDoc = Banana.application.openDocument(fileName);
    Test.assert(banDoc, "Banana document " + fileName + " not found");
    if (!banDoc)
        return;

    var params = InitParameters(banDoc);
    params.accountId = "1001";
    params.interestRateDebit = 5.00;
    params.interestRateCredit = 1.00;
    for (var key in settings)
        params[key] = settings[key];
    // verify after all params are set, as exec() does
    Test.assert(VerifyParameters(params), "VerifyParameters failed");
    Test.assert(banDoc.table("Accounts").findRowByValue("Account", params.accountId),
        "Account " + params.accountId + " not found");

    var returnValue = CalcInterest(banDoc, params);

    // Logged values are compared with the expected results
    testLogger.addSection(sectionName);
    testLogger.addKeyValue("File hash", banDoc.info("Base", "HashTotal"));
    testLogger.addKeyValue("accountId", params.accountId);
    testLogger.addKeyValue("startDate", params.startDate);
    testLogger.addKeyValue("endDate", params.endDate);
    testLogger.addKeyValue("daysYear", params.daysYear);
    testLogger.addKeyValue("roundDecimals", params.roundDecimals);
    testLogger.addKeyValue("interestRateDebit", params.interestRateDebit);
    testLogger.addKeyValue("interestRateCredit", params.interestRateCredit);
    testLogger.addKeyValue("daysNumberTotalDebit", returnValue.daysNumberTotalDebit);
    testLogger.addKeyValue("daysNumberTotalCredit", returnValue.daysNumberTotalCredit);
    testLogger.addKeyValue("interestAmountDebit", returnValue.interestAmountDebit);
    testLogger.addKeyValue("interestAmountCredit", returnValue.interestAmountCredit);
    // exact value rounded once to 2 decimals (new version only)
    if (typeof returnValue.transactionAmountDebit !== "undefined") {
        testLogger.addKeyValue("transactionAmountDebit", returnValue.transactionAmountDebit);
        testLogger.addKeyValue("transactionAmountCredit", returnValue.transactionAmountCredit);
    }

    // Check with Banana's currentInterest() (CompareCurrentInterest() of the extension).
    // Banana uses Act/365 Fixed: for Act/360 its amounts are converted with factor 365/360.
    var compare = CompareCurrentInterest(banDoc, params, returnValue);
    var bananaDebit = Number(compare.debit);
    var bananaCredit = Number(compare.credit);
    var factor = 365 / params.daysYear;
    testLogger.addKeyValue("bananaInterestDebit", bananaDebit);
    testLogger.addKeyValue("bananaInterestCredit", bananaCredit);
    // same days count as currentInterest(): amounts must match (Banana rounds to 2 decimals)
    Test.assert(Math.abs(bananaDebit * factor - Number(returnValue.interestAmountDebit)) < 0.01,
        "debit interest differs from currentInterest: " + (bananaDebit * factor) + " / " + returnValue.interestAmountDebit);
    Test.assert(Math.abs(bananaCredit * factor - Number(returnValue.interestAmountCredit)) < 0.01,
        "credit interest differs from currentInterest: " + (bananaCredit * factor) + " / " + returnValue.interestAmountCredit);
    // transaction amounts are rounded twice (roundDecimals, then file decimals):
    // they can differ by one cent from currentInterest
    if (compare.differenceDebit !== null) {
        Test.assert(Math.abs(Number(compare.differenceDebit)) < 0.011,
            "debit transaction amount differs from currentInterest: " + compare.differenceDebit);
        Test.assert(Math.abs(Number(compare.differenceCredit)) < 0.011,
            "credit transaction amount differs from currentInterest: " + compare.differenceCredit);
    }
    // displayText uses locale date/number formats: results may differ between machines
    //testLogger.addText(returnValue.displayText);
}
