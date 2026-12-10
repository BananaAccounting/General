// This script calculate an interest rate for the defined period
// @id = ch.banana.script.calcinterest.js
// @version = 1.0
// @pubdate = 2026-12-03
// @publisher = Banana.ch SA
// @description = Calculate interest on account (exact days)
// @task = app.command
// @outputformat = none
// @inputdatasource = none
// @doctype = 100.*;110.*;130.*
// @timeout = -1
//

function exec(string) {
    if (!Banana.document)
        return;
    Banana.document.clearMessages();

    if (!settingsDialog())
        return;
    var parameters = LoadParameters(Banana.document);

    if (!parameters.accountId) {
        Banana.document.addMessage("Account number is empty");
        return;
    }

    var datePeriod = Banana.Ui.getPeriod('Choose period', Banana.document.startPeriod(), Banana.document.endPeriod())
    if (!datePeriod || typeof datePeriod.startDate === "undefined")
        return;
    parameters.startDate = datePeriod.startDate;
    parameters.endDate = datePeriod.endDate;


    // parameters.addTextAccountCard = Banana.Ui.showQuestion(dialogHeader, "Display account card data?");

    //
    // internal variable definition 
    //
    if (!VerifyParameters(parameters)) {
        return false;
    }
    var calcInterestObj = CalcInterest(Banana.document, parameters);
    Banana.Ui.showText(calcInterestObj.displayText);
}

function settingsDialog() {
    if (!Banana.document)
        return false;
    var parameters = LoadParameters(Banana.document);
    var convertedParam = ConvertParam(parameters, GetBalanceSheetAccounts(Banana.document));
    if (!Banana.Ui.openPropertyEditor('Calculate interest rate', convertedParam))
        return false;
    for (var i = 0; i < convertedParam.data.length; i++) {
        if (typeof convertedParam.data[i].readValue == "function")
            convertedParam.data[i].readValue();
    }
    // invalid values are replaced by the defaults (rates 0%, decimals 3):
    // the values used are shown in the printout
    parameters.interestRateDebit = ParseRate(parameters.interestRateDebit);
    parameters.interestRateCredit = ParseRate(parameters.interestRateCredit);
    if (parameters.interestRateDebit === null)
        parameters.interestRateDebit = 0;
    if (parameters.interestRateCredit === null)
        parameters.interestRateCredit = 0;
    parameters.roundDecimals = GetRoundDecimals(parameters.roundDecimals);
    // save only the parameters edited in the dialog
    Banana.document.setScriptSettings(JSON.stringify({
        accountId: parameters.accountId,
        interestRateDebit: parameters.interestRateDebit,
        interestRateCredit: parameters.interestRateCredit,
        daysYear: parameters.daysYear,
        roundDecimals: parameters.roundDecimals,
        compareCurrentInterest: parameters.compareCurrentInterest
    }));
    return true;
}

// accounts: list returned by GetBalanceSheetAccounts()
function ConvertParam(param, accounts) {
    var convertedParam = {};
    convertedParam.version = '1.0';
    convertedParam.data = [];

    var accountItems = [];
    var accountValue = '';
    for (var i = 0; i < accounts.length; i++) {
        accountItems.push(accounts[i].text);
        if (accounts[i].id == param.accountId)
            accountValue = accounts[i].text;
    }

    var currentParam = {};
    currentParam.name = 'accountId';
    currentParam.title = 'Account';
    currentParam.type = 'combobox';
    currentParam.items = accountItems;
    // saved account no longer in the list -> empty, exec() shows a message
    currentParam.value = accountValue;
    currentParam.defaultvalue = accountItems.length > 0 ? accountItems[0] : '';
    currentParam.readValue = function () {
        // map the selected text back to the account id (ids may contain " - ")
        param.accountId = '';
        for (var j = 0; j < accounts.length; j++) {
            if (accounts[j].text == this.value) {
                param.accountId = accounts[j].id;
                break;
            }
        }
    };
    convertedParam.data.push(currentParam);

    currentParam = {};
    currentParam.name = 'interestRateDebit';
    currentParam.title = 'Interest rate on debit balance in %';
    currentParam.type = 'string';
    currentParam.value = FormatRate(param.interestRateDebit);
    currentParam.defaultvalue = '0.00';
    // keep the raw text, converted with ParseRate() (invalid -> 0%)
    currentParam.readValue = function () {
        param.interestRateDebit = this.value;
    };
    convertedParam.data.push(currentParam);

    currentParam = {};
    currentParam.name = 'interestRateCredit';
    currentParam.title = 'Interest rate on credit balance in %';
    currentParam.type = 'string';
    currentParam.value = FormatRate(param.interestRateCredit);
    currentParam.defaultvalue = '0.00';
    currentParam.readValue = function () {
        param.interestRateCredit = this.value;
    };
    convertedParam.data.push(currentParam);

    currentParam = {};
    currentParam.name = 'daysYear';
    // daysYear is saved as number (365/360); the item text is only for display
    var dayCountAct365 = GetDayCountText(365);
    var dayCountAct360 = GetDayCountText(360);
    currentParam.title = 'Day count convention';
    currentParam.type = 'combobox';
    currentParam.items = [dayCountAct365, dayCountAct360];
    currentParam.value = param.daysYear == 360 ? dayCountAct360 : dayCountAct365;
    currentParam.defaultvalue = dayCountAct365;
    currentParam.readValue = function () {
        param.daysYear = this.value == dayCountAct360 ? 360 : 365;
    };
    convertedParam.data.push(currentParam);

    currentParam = {};
    currentParam.name = 'roundDecimals';
    // rounding of the interest amounts (at most the decimals of the accounting file)
    currentParam.title = 'Round the interest amount to nr. of decimals';
    currentParam.type = 'string';
    currentParam.value = String(param.roundDecimals);
    currentParam.defaultvalue = '3';
    currentParam.readValue = function () {
        // raw text, converted with GetRoundDecimals() (invalid -> default 3)
        param.roundDecimals = this.value;
    };
    convertedParam.data.push(currentParam);

    currentParam = {};
    currentParam.name = 'compareCurrentInterest';
    currentParam.title = 'Check with Banana function currentInterest() (Act/365 only)';
    currentParam.type = 'bool';
    currentParam.value = param.compareCurrentInterest ? true : false;
    currentParam.defaultvalue = false;
    currentParam.readValue = function () {
        param.compareCurrentInterest = this.value;
    };
    convertedParam.data.push(currentParam);

    return convertedParam;
}

// Day count convention text, shared by the dialog and the printout
function GetDayCountText(daysYear) {
    return daysYear == 360 ? 'Act/360 (actual days / 360)' : 'Act/365 Fixed (actual days / 365)';
}

// Balance sheet accounts of the Accounts table.
// Double entry: accounts with BClass 1 and 2 (groups, income and expenses excluded).
// Income/expenses and cash book: if no account has BClass 1 or 2, all accounts are taken,
// as the Accounts table contains only balance sheet accounts (income/expenses are in Categories).
// Cost centers (.) and segments (:) are always excluded.
// Returns [{ id: "1001", text: "1001 - Cash" }, ...]
function GetBalanceSheetAccounts(doc) {
    var accounts = [];
    var allAccounts = [];
    if (!doc)
        return accounts;
    var table = doc.table('Accounts');
    if (!table)
        return accounts;
    for (var i = 0; i < table.rowCount; i++) {
        var tRow = table.row(i);
        var id = tRow.value('Account');
        if (!id || id.charAt(0) == '.' || id.charAt(0) == ':')
            continue;
        var account = { id: id, text: id + ' - ' + tRow.value('Description') };
        allAccounts.push(account);
        var bClass = String(tRow.value('BClass'));
        if (bClass === '1' || bClass === '2')
            accounts.push(account);
    }
    return accounts.length > 0 ? accounts : allAccounts;
}

// Numbers are shown with 2 to 3 decimals (0 -> "0.00", 2.125 -> "2.125");
// raw text entered by the user (reopened dialog) is shown unchanged
function FormatRate(value) {
    if (typeof value !== "number" || isNaN(value))
        return value === null || typeof value === "undefined" ? "0.00" : String(value);
    var text = value.toFixed(3);
    if (text.charAt(text.length - 1) == '0')
        text = text.substring(0, text.length - 1);
    return text;
}

// Returns the rate as number (0..100, rounded to 3 decimals) or null if invalid.
// Accepts '.' or ',' as decimal separator; empty means 0 as in getDouble's default.
function ParseRate(value) {
    var text = String(value === null || typeof value === "undefined" ? "" : value).trim();
    if (text.length == 0)
        return 0;
    if (!/^\d+([.,]\d+)?$/.test(text))
        return null;
    text = text.replace(',', '.');
    // SDecimal avoids binary floating point errors when rounding
    var rate = Number(Banana.SDecimal.round(text, { 'decimals': 3 }));
    if (rate < 0 || rate > 100)
        return null;
    return rate;
}

// InitParameters defaults overridden by the settings saved in the document
function LoadParameters(doc) {
    var parameters = InitParameters(doc);
    if (!doc)
        return parameters;
    var savedParam = doc.getScriptSettings();
    if (savedParam && savedParam.length > 0) {
        var saved = JSON.parse(savedParam);
        for (var key in saved)
            parameters[key] = saved[key];
    }
    return parameters;
}

function InitParameters(doc) {
    var parameters = {};

    if (!doc)
        return parameters;

    parameters.accountId = "1001";
    // Rate in % for interest on debit 
    parameters.interestRateDebit = 0;
    // Rate in % for interest on credit 
    parameters.interestRateCredit = 0;
    parameters.startDate = doc.startPeriod();
    parameters.endDate = doc.endPeriod();
    // Base vor interest calculation, valid number are 360 and 365
    parameters.daysYear = 365;
    // round the interest amount to nr. of decimals (at most the decimals of the accounting file)
    parameters.roundDecimals = 3;
    // if true use budget data
    parameters.useBudgetData = false;
    // display account card
    parameters.addTextAccountCard = true;
    // show the interest calculated by Banana currentInterest() in the printout
    parameters.compareCurrentInterest = false;
    return parameters;
}

function VerifyParameters(param) {
    var returnValue = true;
    if (param.startDate === "undefined" || param.startDate.length == 0) {
        returnValue = false;
    }
    if (param.endDate === "undefined" || param.endDate.length == 0) {
        returnValue = false;
    }
    return returnValue;
}

function CalcInterest(doc, param) {

    //
    // 
    // return values
    var rv = {};
    rv.daysNumberTotalDebit = 0;
    rv.daysNumberTotalCredit = 0;
    rv.interestAmountDebit = 0;
    rv.interestAmountCredit = 0;
    rv.endBalance = 0;
    rv.displayText = "";

    if (!doc)
        return rv;

    rv.accountDescription = doc.table("Accounts").findRowByValue("Account", param.accountId).value("Description");
    // internal variable definition 
    var daysNumberDebit = 0;
    var daysNumberCredit = 0;
    var days = 0;
    var textAccount = "";
    var accountCard;
    var progressBar = Banana.application.progressBar;
    var accountingInfo = AccountingInfo(doc);

    if (!param.useBudgetData) {
        accountCard = doc.currentCard(param.accountId, param.startDate, param.endDate);
    }
    else {
        accountCard = doc.budgetCard(param.accountId, param.startDate, param.endDate);
    }
    progressBar.start(accountCard.rowCount);

    var oneDay = 24 * 3600 * 1000;
    var dStart = Banana.Converter.toDate(param.startDate);
    var tStart = Date.UTC(dStart.getFullYear(), dStart.getMonth(), dStart.getDate());
    var dEnd = Banana.Converter.toDate(param.endDate);
    var tEnd = Date.UTC(dEnd.getFullYear(), dEnd.getMonth(), dEnd.getDate());

    for (rowNr = 0; rowNr < accountCard.rowCount; rowNr++) {

        if (!progressBar.step(1))
            break;
        daysNumberDebit = 0;
        daysNumberCredit = 0;
        days = 0;
        // balance as text from the account card: used as is in the SDecimal calculations
        var balance = accountCard.value(rowNr, 'JBalance');
        if (accountingInfo.multiCurrency)
            balance = accountCard.value(rowNr, 'JBalanceAccountCurrency');
        // empty or missing value: zero balance, the row gives no numbers
        if (!balance)
            balance = "0";
        // sign of the balance: 1 debit, -1 credit, 0 zero
        var balanceSign = Banana.SDecimal.sign(balance);

        var dateTransaction = accountCard.value(rowNr, 'JDate');
        var d1 = Banana.Converter.toDate(dateTransaction);
        // Days count as Banana currentInterest(): first day excluded, last day included.
        // Each balance counts from the day after its date up to the next date included,
        // the last balance up to the end date included.
        // Date.UTC: exact calendar days, independent of time zone and DST (summer time).
        // getTime() on local dates is wrong across DST: a day can last 23 or 25 hours.
        var t1 = Date.UTC(d1.getFullYear(), d1.getMonth(), d1.getDate());
        // opening balance (first row at the start date) counts from the start date included
        if (rowNr == 0 && t1 == tStart)
            t1 -= oneDay;
        var t2 = tEnd;
        if (rowNr < accountCard.rowCount - 1) {
            var d2 = Banana.Converter.toDate(accountCard.value(rowNr + 1, 'JDate'));
            t2 = Date.UTC(d2.getFullYear(), d2.getMonth(), d2.getDate());
        }
        days = (t2 - t1) / oneDay;
        // numbers (balance x days) rounded to integer with Banana SDecimal:
        // in floating point e.g. 2.05 * 30 = 61.49999999999999 -> 61 instead of 62
        if (balanceSign > 0) {
            daysNumberDebit = Number(Banana.SDecimal.round(
                Banana.SDecimal.multiply(balance, days), { 'decimals': 0 }));
            rv.daysNumberTotalDebit += daysNumberDebit;
        }
        if (balanceSign < 0) {
            daysNumberCredit = Number(Banana.SDecimal.round(
                Banana.SDecimal.multiply(Banana.SDecimal.abs(balance), days), { 'decimals': 0 }));
            rv.daysNumberTotalCredit += daysNumberCredit;
        }
        textAccount += Banana.Converter.toLocaleDateFormat(dateTransaction) + "\t" + Banana.Converter.toLocaleNumberFormat(balance) + "\t" + days;
        textAccount += "\t" + daysNumberDebit + "\t" + rv.daysNumberTotalDebit + "\t" + daysNumberCredit + "\t" + rv.daysNumberTotalCredit + "\n";
    }
    // calculate interest
    var interestExactDebit = rv.daysNumberTotalDebit * param.interestRateDebit / param.daysYear / 100;
    var interestExactCredit = rv.daysNumberTotalCredit * param.interestRateCredit / param.daysYear / 100;
    // interest amounts rounded with Banana SDecimal to the decimals chosen by the user
    // (toFixed() can round down values like 1.0005 because of the binary representation);
    // toFixed(10) only converts the number to a string without exponent notation
    param.roundDecimals = GetRoundDecimals(param.roundDecimals);
    rv.interestAmountDebit = Banana.SDecimal.round(interestExactDebit.toFixed(10), { 'decimals': param.roundDecimals });
    rv.interestAmountCredit = Banana.SDecimal.round(interestExactCredit.toFixed(10), { 'decimals': param.roundDecimals });
    // transaction amounts: interest amount rounded to roundDecimals, then to the decimals
    // of the accounting file (as the original extension). If roundDecimals is greater than
    // the file decimals the result can differ by one unit from currentInterest
    // (e.g. 250.6849 -> 250.685 -> 250.69); with roundDecimals = file decimals it is equal.
    rv.amountDecimals = GetAmountDecimals(doc);
    rv.transactionAmountDebit = Banana.SDecimal.round(rv.interestAmountDebit, { 'decimals': rv.amountDecimals });
    rv.transactionAmountCredit = Banana.SDecimal.round(rv.interestAmountCredit, { 'decimals': rv.amountDecimals });
    // write results
    if (!param.useBudgetData) {
        rv.displayText += "Current data account:\t" + param.accountId + " " + rv.accountDescription + "\n";
    }
    else {
        rv.displayText += "Budget data account :\t" + param.accountId + " " + rv.accountDescription + "\n";
    }

    rv.displayText += "Start Date:\t" + Banana.Converter.toLocaleDateFormat(param.startDate) + "\n";
    rv.displayText += "End Date:\t" + Banana.Converter.toLocaleDateFormat(param.endDate) + "\n";
    rv.displayText += "Balance:\t" + Banana.Converter.toLocaleNumberFormat(doc.currentBalance(param.accountId, param.startDate, param.endDate).balance) + "\n";
    rv.displayText += "\n"
    rv.displayText += "Debit:\n"
    rv.displayText += "Numbers debit:\t" + rv.daysNumberTotalDebit + "\n";
    rv.displayText += "Interest rate % :\t" + param.interestRateDebit + "\n";
    rv.displayText += "Interest amount:\t" + Banana.Converter.toLocaleNumberFormat(rv.interestAmountDebit, param.roundDecimals) + "\n";
    rv.displayText += "\n"
    rv.displayText += "Credit:\n"
    rv.displayText += "Numbers credit:\t" + rv.daysNumberTotalCredit + "\n";
    rv.displayText += "Interest rate % :\t" + param.interestRateCredit + "\n";
    rv.displayText += "Interest amount:\t" + Banana.Converter.toLocaleNumberFormat(rv.interestAmountCredit, param.roundDecimals) + "\n";
    rv.displayText += "\n";
    rv.displayText += "Day count convention:\t" + GetDayCountText(param.daysYear) + "\n";
    if (param.compareCurrentInterest)
        rv.displayText += CompareCurrentInterest(doc, param, rv);
    // add account card data
    if (param.addTextAccountCard === true) {
        rv.displayText += "Date" + "\t" + "Balance" + "\t" + "Days" + "\t" + "#Debit" + "\t" + "#TotalDebit" + "\t" + "#Credit" + "\t" + "#TotalCredit" + "\n";
        rv.displayText += textAccount;
        // rv.displayText += accountCard.toTsv(["JCTransactionDate", "JCBalance", "JCBalanceCurrency"]);
    }
    // add transactions to DocumentChange object
    var transactionsOutput = CreateTransactions(doc, param, rv);
    if (transactionsOutput.length > 0) {
        rv.displayText += "\n";
        rv.displayText += "--------------------- Transactions List ---------------------\n";
        rv.displayText += transactionsOutput;
    }

    progressBar.finish();

    return rv;
}

// roundDecimals as integer 0..10, default 3 if invalid
function GetRoundDecimals(value) {
    var text = String(value === null || typeof value === "undefined" ? "" : value).trim();
    if (!/^([0-9]|10)$/.test(text))
        return 3;
    return Number(text);
}

// Decimals of the amounts of the accounting file (file properties), default 2
function GetAmountDecimals(doc) {
    var decimals = parseInt(doc.info("Base", "DecimalsAmounts"), 10);
    return isNaN(decimals) ? 2 : decimals;
}

// Interest calculated by Banana currentInterest() (budgetInterest() for budget data).
// Banana uses Act/365 Fixed and the same days count: with Act/360 there is nothing to compare.
function CompareCurrentInterest(doc, param, rv) {
    var functionName = param.useBudgetData ? "budgetInterest()" : "currentInterest()";
    var text = "\nCheck: interest calculated by the Banana function " + functionName + "\n";
    if (param.daysYear != 365) {
        text += "Not available:\t" + functionName + " uses Act/365 Fixed\n\n";
        return text;
    }
    var debit = 0;
    var credit = 0;
    // positive rate = interest on debit, negative rate = interest on credit
    if (!param.useBudgetData) {
        debit = doc.currentInterest(param.accountId, String(param.interestRateDebit), param.startDate, param.endDate);
        credit = doc.currentInterest(param.accountId, String(-param.interestRateCredit), param.startDate, param.endDate);
    }
    else {
        debit = doc.budgetInterest(param.accountId, String(param.interestRateDebit), param.startDate, param.endDate);
        credit = doc.budgetInterest(param.accountId, String(-param.interestRateCredit), param.startDate, param.endDate);
    }
    // sign of the returned value is not documented: compare absolute values
    debit = Banana.SDecimal.abs(debit);
    credit = Banana.SDecimal.abs(credit);
    text += "Interest amount debit:\t" + Banana.Converter.toLocaleNumberFormat(debit, rv.amountDecimals);
    text += CompareCurrentInterestDifference(debit, rv.transactionAmountDebit, rv.amountDecimals) + "\n";
    text += "Interest amount credit:\t" + Banana.Converter.toLocaleNumberFormat(credit, rv.amountDecimals);
    text += CompareCurrentInterestDifference(credit, rv.transactionAmountCredit, rv.amountDecimals) + "\n";
    // empty line to separate the account card table
    text += "\n";
    return text;
}

function CompareCurrentInterestDifference(bananaAmount, amount, decimals) {
    var difference = Banana.SDecimal.subtract(amount, bananaAmount);
    if (Banana.SDecimal.isZero(difference))
        return "";
    return "\tdifference: " + Banana.Converter.toLocaleNumberFormat(difference, decimals);
}

function CreateTransactions(doc, param, calcInterests) {
    var output = "";
    if (!doc)
        return output;
    var accountingInfo = AccountingInfo(doc);

    if (accountingInfo.isDoubleEntry) {
        output += CreateTransactionsDoubleEntry(doc, param, calcInterests, accountingInfo);
    }
    else if (accountingInfo.isIncomeExpenses) {
        output += CreateTransactionsIncomeExpenses(doc, param, calcInterests, accountingInfo);
    }
    return output;
}

function CreateTransactionsDoubleEntry(doc, param, calcInterests, accountingInfo) {
    var output = "";
    if (!calcInterests)
        return output;
    var tableName = "Transactions";
    // The transaction will be saved using the closing date entered by the user.
    // var currentDate = Banana.Converter.toInternalDateFormat(new Date());
    var columns = GetVisibleColumns(tableName, doc);
    var texts = SetTexts(doc);

    if (!Banana.SDecimal.isZero(calcInterests.transactionAmountDebit)) {
        output = CreateTransactionsDoubleEntryHeader(tableName, columns, doc);
        output += param.endDate + "\t";
        //Doc
        if (columns.indexOf("Doc") >= 0)
            output += "\t";
        //Description
        output += texts.debitinterests + " " + param.interestRateDebit + "% ";
        output += texts.from + " " + Banana.Converter.toLocaleDateFormat(param.startDate) + " ";
        output += texts.to + " " + Banana.Converter.toLocaleDateFormat(param.endDate) + "   \t";
        //AccountDebit
        output += param.accountId + "\t";
        //AccountCredit
        output += "[CA]\t";
        //Amount
        output += Banana.Converter.toLocaleNumberFormat(calcInterests.transactionAmountDebit, calcInterests.amountDecimals);
        output += "\n";
    }
    if (!Banana.SDecimal.isZero(calcInterests.transactionAmountCredit)) {
        if (output.length <= 0)
            output = CreateTransactionsDoubleEntryHeader(tableName, columns, doc);
        //Date
        output += param.endDate + "\t";
        //Doc
        if (columns.indexOf("Doc") >= 0)
            output += "\t";
        //Description
        output += texts.creditinterests + " " + param.interestRateCredit + "% ";
        output += texts.from + " " + Banana.Converter.toLocaleDateFormat(param.startDate) + " ";
        output += texts.to + " " + Banana.Converter.toLocaleDateFormat(param.endDate) + "   \t";
        //AccountDebit
        output += "[CA]\t";
        //AccountCredit
        output += param.accountId + "\t";
        //Amount
        output += Banana.Converter.toLocaleNumberFormat(calcInterests.transactionAmountCredit, calcInterests.amountDecimals);
        output += "\n";
    }
    return output;
}

function CreateTransactionsDoubleEntryHeader(tableName, columns, doc) {
    var output = "";
    output += "Date\t";
    if (columns.indexOf("Doc") >= 0)
        output += "Doc\t";
    output += "Description\t\t\t\t";
    output += "AccountDebit\t";
    output += "AccountCredit\t";
    output += "Amount\t";
    output += "\n";
    return output;
}

function CreateTransactionsIncomeExpenses(doc, param, calcInterests, accountingInfo) {
    var output = "";
    if (!calcInterests)
        return output;
    var tableName = "Transactions";
    // The transaction will be saved using the closing date entered by the user.
    //var currentDate = Banana.Converter.toInternalDateFormat(new Date());
    var columns = GetVisibleColumns(tableName, doc);
    var texts = SetTexts(doc);

    if (!Banana.SDecimal.isZero(calcInterests.transactionAmountDebit)) {
        output = CreateTransactionsIncomeExpensesHeader(tableName, columns, doc);
        //Date
        output += param.endDate + "\t";
        //Doc
        if (columns.indexOf("Doc") >= 0)
            output += "\t";
        //Description
        output += texts.debitinterests + " " + param.interestRateDebit + "% ";
        output += texts.from + " " + Banana.Converter.toLocaleDateFormat(param.startDate) + " ";
        output += texts.to + " " + Banana.Converter.toLocaleDateFormat(param.endDate) + "   \t";
        //Income
        output += Banana.Converter.toLocaleNumberFormat(calcInterests.transactionAmountDebit, calcInterests.amountDecimals) + "\t";
        //Expenses
        output += "\t"
        //Account
        output += param.accountId + "\t";
        //Category
        output += "[CA]";
        output += "\n";
    }
    if (!Banana.SDecimal.isZero(calcInterests.transactionAmountCredit)) {
        if (output.length <= 0)
            output = CreateTransactionsIncomeExpensesHeader(tableName, columns, doc);
        //Date
        output += param.endDate + "\t";
        //Doc
        if (columns.indexOf("Doc") >= 0)
            output += "\t";
        //Description
        output += texts.creditinterests + " " + param.interestRateCredit + "% ";
        output += texts.from + " " + Banana.Converter.toLocaleDateFormat(param.startDate) + " ";
        output += texts.to + " " + Banana.Converter.toLocaleDateFormat(param.endDate) + "   \t";
        //Income
        output += "\t"
        //Expenses
        output += Banana.Converter.toLocaleNumberFormat(calcInterests.transactionAmountCredit, calcInterests.amountDecimals)+ "\t";
        //Account
        output += param.accountId + "\t";
        //Category
        output += "[CA]";
        output += "\n";
    }
    return output;
}

function CreateTransactionsIncomeExpensesHeader(tableName, columns, doc) {
    var output = "";
    output += "Date\t";
    if (columns.indexOf("Doc") >= 0)
        output += "Doc\t";
    output += "Description\t\t\t\t";
    output += "Income\t";
    output += "Expenses\t";
    output += "Account\t";
    output += "Category\t";
    output += "\n";
    return output;
}

function AccountingInfo(doc) {

    var accountingInfo = {};
    accountingInfo.isDoubleEntry = false;
    accountingInfo.isIncomeExpenses = false;
    accountingInfo.isCashBook = false;
    accountingInfo.multiCurrency = false;
    accountingInfo.withVat = false;
    accountingInfo.vatAccount = "";
    accountingInfo.customersGroup = "";
    accountingInfo.suppliersGroup = "";
    accountingInfo.vatNumber = "";
    accountingInfo.fiscalNumber = "";

    if (doc) {
        var fileGroup = doc.info("Base", "FileTypeGroup");
        var fileNumber = doc.info("Base", "FileTypeNumber");
        var fileVersion = doc.info("Base", "FileTypeVersion");

        if (fileGroup == "100")
            accountingInfo.isDoubleEntry = true;
        else if (fileGroup == "110")
            accountingInfo.isIncomeExpenses = true;
        else if (fileGroup == "130")
            accountingInfo.isCashBook = true;

        if (fileNumber == "110") {
            accountingInfo.withVat = true;
        }
        if (fileNumber == "120") {
            accountingInfo.multiCurrency = true;
        }
        if (fileNumber == "130") {
            accountingInfo.multiCurrency = true;
            accountingInfo.withVat = true;
        }

        if (doc.info("AccountingDataBase", "VatAccount"))
            accountingInfo.vatAccount = doc.info("AccountingDataBase", "VatAccount");

        if (doc.info("AccountingDataBase", "CustomersGroup"))
            accountingInfo.customersGroup = doc.info("AccountingDataBase", "CustomersGroup");
        if (doc.info("AccountingDataBase", "SuppliersGroup"))
            accountingInfo.suppliersGroup = doc.info("AccountingDataBase", "SuppliersGroup");

        if (doc.info("AccountingDataBase", "VatNumber"))
            accountingInfo.vatNumber = doc.info("AccountingDataBase", "VatNumber");
        if (doc.info("AccountingDataBase", "FiscalNumber"))
            accountingInfo.fiscalNumber = doc.info("AccountingDataBase", "FiscalNumber");
    }
    return accountingInfo;
}

function GetVisibleColumns(tableName, doc) {
    var columns = [];
    if (!doc)
        return columns;
    var table = doc.table(tableName);
    if (table) {
        for (var i = 0; i < table.rowCount; i++) {
            var tRow = table.row(i);
            var jsonString = tRow.toJSON();
            if (jsonString.length > 0) {
                var jsonObj = JSON.parse(jsonString);
                for (var key in jsonObj) {
                    if (IsColumnVisible(key, tableName, doc)) {
                        columns.push(key);
                    }
                }
                break;
            }
        }
    }
    return columns;
}

function IsColumnVisible(columnName, tableName, doc) {
    if (!doc)
        return false;
    var table = doc.table(tableName);
    if (!table)
        return false;
    var tColumn = doc.table(tableName).column(columnName, "Base");
    if (!tColumn)
        return false;
    return tColumn.visible;
}

function SetTexts(doc) {
    var language = 'en';
    if (doc)
        language = doc.locale;
    if (language.length > 2)
        language = language.substring(0, 2);

    var texts = {};
    if (language == 'fr') {
       texts.debitinterests = 'Intérêts débiteurs';
       texts.creditinterests = 'Intérêts créditeurs';
       texts.from = 'du';
       texts.to = 'au';
    } else if (language == 'de') {
       texts.debitinterests = 'Sollzinsen';
       texts.creditinterests = 'Habenzinsen';
       texts.from = 'vom';
       texts.to = 'bis';
    } else if (language == 'it') {
       texts.debitinterests = 'Interessi debitori';
       texts.creditinterests = 'Interessi creditori';
       texts.from = 'dal';
       texts.to = 'al';
    } else {
       texts.debitinterests = 'Debit interests';
       texts.creditinterests = 'Credit interests';
       texts.from = 'from';
       texts.to = 'to';
    }
    return texts;
 }
 