import random, datetime as dt
random.seed(42)
D=dt.date
tx=[]  # (date, type, desc, out, in)
def add(d,t,desc,out=0,inn=0): tx.append((d,t,desc,round(out,2),round(inn,2)))
months=[(2026,6),(2026,7),(2026,8),(2026,9),(2026,10),(2026,11)]
season={6:1.15,7:1.2,8:1.1,9:1.0,10:0.85,11:0.7}
surn=["PATEL","HUGHES","OKAFOR","BRENNAN","WALSH","KHAN","DAVIES","MORRISON","FLETCHER","NOWAK","EDWARDS","GRANT","SHAW","AHMED","PRICE","LLOYD-JONES","HARRIS","BAKER","FOSTER","REID"]
jobs=["ROOF REPAIR","RIDGE TILES","FLAT ROOF","RE-ROOF DEP","CHIMNEY FLASH","GUTTERS","EPDM ROOF","SLIPPED TILES","FASCIA SOFFIT","LEAD WORK"]
inv=1041
for y,m in months:
    s=season[m]
    # customer income
    target=7500*s*0.9
    got=0
    while got<target:
        d=D(y,m,random.randint(1,28))
        size=random.choice([280,350,420,650,890,1250,1800,2400,3200,4600])*random.uniform(.9,1.1)
        size=round(size/5)*5
        if random.random()<.12:
            add(d,"DEP","CASH DEPOSIT HIGH ST",inn=round(size,-1)); got+=round(size,-1); continue
        name=random.choice(["MR","MRS","MS","DR"])+" "+random.choice("ABCDJKLMPRST")+" "+random.choice(surn)
        if random.random()<.15: name=random.choice(["HILLCREST LETTINGS LTD","OAKWOOD PROPERTY MGMT","RIVERSIDE HOMES LTD","ST MARKS PAROCHIAL CH"])
        add(d,"FPI",f"{name} INV{inv} {random.choice(jobs)}",inn=size); inv+=1; got+=size
    # fixed outgoings
    add(D(y,m,1),"DD","CANALSIDE VAN FINANCE AGR 7781203",out=389.40)
    add(D(y,m,3),"DD","TRADESURE INS PL/EL POLICY",out=64.17)
    add(D(y,m,5),"DD","MERCIA MOTOR INS VAN",out=118.55)
    add(D(y,m,8),"DD","VODAFONE LTD",out=42.00)
    add(D(y,m,12),"SO","HOLLIS & CO ACCOUNTANTS",out=95.00)
    add(D(y,m,15),"DD","XERO UK LTD",out=33.00)
    add(D(y,m,20),"DD","NEST PENSIONS",out=250.00)
    add(D(y,m,28),"TFR","TO A/C 40-11-22 33445566 DRAWINGS",out=2350.00)
    add(D(y,m,28),"SO","SAVINGS - TAX POT",out=450.00)
    lastday=(D(y,m%12+1,1) if m<12 else D(y+1,1,1))-dt.timedelta(days=1)
    add(lastday,"CHG","ACCOUNT FEE",out=8.50)
    # materials
    for _ in range(int(random.randint(6,8)*s)):
        d=D(y,m,random.randint(1,28))
        merch=random.choice(["TRAVIS PERKINS","JEWSON LTD","ROOFING SUPERSTORE","SCREWFIX DIRECT","SIG ROOFING","TOOLSTATION","BUILDBASE"])
        add(d,"DEB",f"{merch} {random.choice(['CD 4412','CD 4412','ONLINE'])}",out=round(random.uniform(22,360),2))
    # fuel
    for _ in range(random.randint(5,7)):
        d=D(y,m,random.randint(1,28))
        add(d,"DEB",random.choice(["SHELL ","BP ","ESSO ","TESCO PFS "])+random.choice(["RINGWAY","MILL RD","A38","NORTHFIELD"])+" CD 4412",out=round(random.uniform(55,98),2))
    # skips / scaffold / labour
    for _ in range(int(1.5*s)+1):
        add(D(y,m,random.randint(1,28)),"FPO","BRIGHTWAY SKIPS LTD",out=random.choice([240,260,295]))
    for _ in range(int(1.3*s)):
        add(D(y,m,random.randint(1,28)),"FPO","K DOYLE SCAFFOLDING",out=random.choice([380,450,520]))
    if s>=1.1:
        add(D(y,m,random.randint(20,27)),"FPO","T RYAN LABOUR WK",out=random.choice([600,720,840]))
    # small stuff
    for _ in range(random.randint(2,4)):
        add(D(y,m,random.randint(1,28)),"DEB",random.choice(["GREGGS","MCDONALDS","COSTA COFFEE","SUBWAY"])+" CD 4412",out=round(random.uniform(4,14),2))
# one-offs
add(D(2026,7,31),"DD","HMRC SELF ASSESSMENT 2ND POA",out=5840.00)
add(D(2026,9,14),"DEB","DVLA VEHICLE TAX CD 4412",out=345.00)
add(D(2026,10,9),"DEB","HILTI GB ONLINE",out=612.38)
add(D(2026,8,19),"FPI","MRS J PATEL REFUND DEP RETURN",inn=0.01) if False else None
tx.sort(key=lambda t:(t[0], 0 if t[4] else 1))
bal=6183.62; opening=bal
rows=[]
for d,t,desc,o,i in tx:
    bal=round(bal-o+i,2); rows.append((d,t,desc,o,i,bal))
tin=sum(r[4] for r in rows); tout=sum(r[3] for r in rows)
print("in",round(tin,2),"out",round(tout,2),"close",bal,"min",min(r[5] for r in rows))
f=lambda v:f"{v:,.2f}" if v else ""
trs="\n".join(f"<tr><td>{d.strftime('%d %b %y')}</td><td>{desc}</td><td>{t}</td><td class=n>{f(i)}</td><td class=n>{f(o)}</td><td class=n>{b:,.2f}</td></tr>" for d,t,desc,o,i,b in rows)
html=f"""<!doctype html><html><head><meta charset=utf-8><title>Thistlewood Bank Statement</title><style>
@page{{size:A4;margin:14mm 12mm}} body{{font:9.5px/1.35 Arial,Helvetica,sans-serif;color:#111;background:#fff}}
.wm{{position:fixed;top:40%;left:-5%;width:110%;text-align:center;transform:rotate(-30deg);font-size:46px;font-weight:700;color:rgba(200,0,0,.13);z-index:9}}
.hd{{display:flex;justify-content:space-between;border-bottom:3px solid #1d5c4a;padding-bottom:8px}}
.logo{{font:700 22px Georgia,serif;color:#1d5c4a}} .logo small{{display:block;font:10px Arial;color:#555}}
.box{{display:flex;gap:20px;margin:12px 0}} .box div{{flex:1;border:1px solid #ccc;padding:8px}}
h3{{margin:0 0 4px;font-size:11px;color:#1d5c4a}} table{{width:100%;border-collapse:collapse}}
th{{background:#1d5c4a;color:#fff;text-align:left;padding:4px}} td{{padding:3px 4px;border-bottom:1px solid #e3e3e3}}
tr:nth-child(even) td{{background:#f6f8f7}} .n{{text-align:right;white-space:nowrap}} thead{{display:table-header-group}}
.ft{{margin-top:12px;font-size:8px;color:#555;border-top:1px solid #ccc;padding-top:6px}}
</style></head><body><div class=wm>SPECIMEN · FICTIONAL BANK · SCHOOL PROJECT</div>
<div class=hd><div class=logo>Thistlewood Bank<small>Business Current Account</small></div>
<div style="text-align:right">Statement 1 Jun 2026 – 30 Nov 2026<br>Statement no. 14<br>Page 1</div></div>
<div class=box><div><h3>Account holder</h3>MR JAMIE MERCER<br>T/A MERCER ROOFING<br>14 Fenwick Close<br>Anytown<br>AN1 2XY</div>
<div><h3>Account details</h3>Sort code: 00-00-00 (specimen)<br>Account no: 00000000 (specimen)<br>Account type: Sole Trader Business Account</div>
<div><h3>Summary</h3>Opening balance: £{opening:,.2f}<br>Money in: £{tin:,.2f}<br>Money out: £{tout:,.2f}<br><b>Closing balance: £{bal:,.2f}</b></div></div>
<table><thead><tr><th>Date</th><th>Description</th><th>Type</th><th class=n>Money in (£)</th><th class=n>Money out (£)</th><th class=n>Balance (£)</th></tr></thead><tbody>
<tr><td>01 Jun 26</td><td>BALANCE BROUGHT FORWARD</td><td></td><td></td><td></td><td class=n>{opening:,.2f}</td></tr>
{trs}</tbody></table>
<div class=ft>Transaction types: FPI Faster Payment In · FPO Faster Payment Out · DD Direct Debit · SO Standing Order · DEB Debit Card · TFR Transfer · DEP Deposit · CHG Charge.<br>
Thistlewood Bank is a fictional bank created for an educational project. This document is not a real bank statement and must not be used as one.</div>
</body></html>"""
open("statement.html","w").write(html)
