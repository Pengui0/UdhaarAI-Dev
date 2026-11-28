"""
Synthetic MSME cashflow generator and Logistic Regression readiness scorer trainer.
Uses only scikit-learn, pandas, and numpy with a fixed random seed for exact
reproducibility. Exports weights matching mlScorer.ts and parity test fixtures.
"""

from __future__ import annotations

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, roc_auc_score
from sklearn.model_selection import train_test_split
from sklearn.preprocessing import StandardScaler

RANDOM_SEED = 42
N_MERCHANTS = 12000
FEATURE_ORDER = [
    "savingsRate",
    "volatilityScore",
    "lowBalanceDays",
    "topCustomerConcentration",
]

ARCHETYPES = [
    {
        "name": "kirana_store",
        "weight": 0.24,
        "daily_inflow_mean": 6800.0,
        "expense_ratio_mean": 0.76,
        "upi_share_mean": 0.62,
        "conc_mean": 6.0,
        "weekend_mult": 1.18,
    },
    {
        "name": "tea_stall",
        "weight": 0.16,
        "daily_inflow_mean": 3100.0,
        "expense_ratio_mean": 0.68,
        "upi_share_mean": 0.74,
        "conc_mean": 9.0,
        "weekend_mult": 1.12,
    },
    {
        "name": "vegetable_vendor",
        "weight": 0.14,
        "daily_inflow_mean": 2700.0,
        "expense_ratio_mean": 0.72,
        "upi_share_mean": 0.42,
        "conc_mean": 11.0,
        "weekend_mult": 1.25,
    },
    {
        "name": "tailor",
        "weight": 0.12,
        "daily_inflow_mean": 4200.0,
        "expense_ratio_mean": 0.58,
        "upi_share_mean": 0.78,
        "conc_mean": 16.0,
        "weekend_mult": 1.08,
    },
    {
        "name": "e_rickshaw_driver",
        "weight": 0.12,
        "daily_inflow_mean": 1650.0,
        "expense_ratio_mean": 0.64,
        "upi_share_mean": 0.55,
        "conc_mean": 12.0,
        "weekend_mult": 1.15,
    },
    {
        "name": "mobile_repair_shop",
        "weight": 0.10,
        "daily_inflow_mean": 4800.0,
        "expense_ratio_mean": 0.67,
        "upi_share_mean": 0.80,
        "conc_mean": 18.0,
        "weekend_mult": 1.22,
    },
    {
        "name": "street_food",
        "weight": 0.12,
        "daily_inflow_mean": 3600.0,
        "expense_ratio_mean": 0.70,
        "upi_share_mean": 0.68,
        "conc_mean": 8.0,
        "weekend_mult": 1.32,
    },
]


def simulate_merchant_dataset(n_samples: int, seed: int) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    archetype_probs = [a["weight"] for a in ARCHETYPES]
    chosen_indices = rng.choice(len(ARCHETYPES), size=n_samples, p=archetype_probs)

    rows = []
    # 6-month calendar grid (180 days) with weekly pattern + festival windows
    days = np.arange(180)
    day_of_week = days % 7  # 5,6 = weekend
    month_idx = days // 30  # 0..5
    # Seasonal wave + festival spikes in month 2 (Diwali/festive) and month 5
    seasonal_mult = 1.0 + 0.09 * np.sin(2 * np.pi * month_idx / 6.0)
    festival_boost = np.where((days >= 68) & (days <= 77), 1.42, 1.0) * np.where(
        (days >= 158) & (days <= 165), 1.28, 1.0
    )

    for idx in chosen_indices:
        arch = ARCHETYPES[int(idx)]

        # Edge-case cohorts: cash-heavy, single-customer-dominated, thin-file (<30d)
        is_cash_heavy = rng.random() < 0.14
        is_concentrated = rng.random() < 0.12
        is_thin_file = rng.random() < 0.10

        history_days = int(rng.integers(12, 29)) if is_thin_file else int(rng.integers(90, 181))
        active_days = days[:history_days]

        upi_share = (
            float(np.clip(rng.normal(0.20, 0.07), 0.08, 0.35))
            if is_cash_heavy
            else float(np.clip(rng.normal(arch["upi_share_mean"], 0.10), 0.25, 0.96))
        )

        # Daily sales simulation with weekly pattern, seasonality, and merchant noise
        base_daily = arch["daily_inflow_mean"] * float(rng.lognormal(0.0, 0.32))
        wk_mult = np.where(day_of_week[:history_days] >= 5, arch["weekend_mult"], 0.94)
        daily_noise = rng.lognormal(mean=0.0, sigma=0.22 if not is_cash_heavy else 0.32, size=history_days)
        digital_daily_inflow = base_daily * upi_share * wk_mult * seasonal_mult[:history_days] * festival_boost[:history_days] * daily_noise

        # Expense ratio + occasional supplier lumpiness
        expense_ratio = float(np.clip(rng.normal(arch["expense_ratio_mean"], 0.12), 0.35, 1.18))
        if is_cash_heavy:
            # Cash-heavy merchants often have lower observed digital surplus due to unrecorded cash sales
            expense_ratio = float(np.clip(expense_ratio + rng.uniform(0.04, 0.12), 0.35, 1.22))

        daily_outflow = (
            base_daily
            * upi_share
            * expense_ratio
            * rng.lognormal(mean=0.0, sigma=0.18, size=history_days)
        )

        # Compute monthly aggregates (mirroring statementParser.ts)
        n_months = max(1, int(np.ceil(history_days / 30)))
        monthly_inflows = []
        monthly_outflows = []
        for m in range(n_months):
            sl = slice(m * 30, min((m + 1) * 30, history_days))
            # Scale partial thin-file month proportionally so monthly avg stays comparable
            days_in_slice = max(1, (sl.stop - sl.start))
            scale = 30.0 / days_in_slice if is_thin_file else 1.0
            monthly_inflows.append(float(digital_daily_inflow[sl].sum()) * scale)
            monthly_outflows.append(float(daily_outflow[sl].sum()) * scale)

        avg_monthly_income = float(np.mean(monthly_inflows))
        avg_monthly_expenses = float(np.mean(monthly_outflows))
        savings_rate = (
            (avg_monthly_income - avg_monthly_expenses) / avg_monthly_income
            if avg_monthly_income > 0
            else 0.0
        )

        if len(monthly_inflows) > 1 and avg_monthly_income > 0:
            volatility_score = float(np.std(monthly_inflows) / avg_monthly_income * 100.0)
        else:
            # Thin-file (<30d): estimate CV from rolling 7-day buckets + thin-file uncertainty
            weekly_bins = [
                float(digital_daily_inflow[i : i + 7].sum())
                for i in range(0, history_days, 7)
                if i + 3 <= history_days
            ]
            if len(weekly_bins) >= 2 and np.mean(weekly_bins) > 0:
                volatility_score = float(np.std(weekly_bins) / np.mean(weekly_bins) * 100.0) + 6.0
            else:
                volatility_score = float(rng.uniform(22.0, 38.0))
        volatility_score = float(np.clip(round(volatility_score, 1), 1.0, 80.0))

        # Running balance simulation matching statementParser.ts (opening 5000, threshold 1000)
        balance = 5000.0
        low_balance_days = 0
        for d in range(history_days):
            balance += float(digital_daily_inflow[d] - daily_outflow[d])
            if balance < 1000.0:
                low_balance_days += 1
        # Normalize low-balance frequency into typical 0..25 day range
        low_balance_days = int(min(25, round(low_balance_days * (30.0 / max(30, history_days)))))

        if is_concentrated:
            top_conc = float(np.clip(rng.normal(66.0, 13.0), 42.0, 95.0))
        else:
            top_conc = float(np.clip(rng.normal(arch["conc_mean"], 7.5), 2.0, 48.0))
        top_conc = float(round(top_conc, 1))

        # Rule-derived risk logit (documented in ml/README.md) + label noise
        # Higher savings_rate lowers risk; higher volatility, low_balance_days, and concentration raise risk.
        rule_logit = (
            -0.35
            - 3.40 * savings_rate
            + 0.048 * volatility_score
            + 0.145 * low_balance_days
            + 0.022 * top_conc
            + (0.35 if is_thin_file else 0.0)
            + (0.20 if is_cash_heavy else 0.0)
        )
        noisy_logit = rule_logit + float(rng.normal(0.0, 0.75))
        risk_prob = 1.0 / (1.0 + np.exp(-noisy_logit))
        label_high_risk = int(rng.random() < risk_prob)

        rows.append(
            {
                "archetype": arch["name"],
                "savingsRate": float(savings_rate),
                "volatilityScore": volatility_score,
                "lowBalanceDays": float(low_balance_days),
                "topCustomerConcentration": top_conc,
                "is_cash_heavy": is_cash_heavy,
                "is_concentrated": is_concentrated,
                "is_thin_file": is_thin_file,
                "label_high_risk": label_high_risk,
            }
        )

    return pd.DataFrame(rows)


def python_score_from_weights(features: np.ndarray, weights: dict) -> tuple[float, int]:
    mean = np.array(weights["scalerMean"], dtype=float)
    scale = np.array(weights["scalerScale"], dtype=float)
    coef = np.array(weights["coefficients"], dtype=float)
    intercept = float(weights["intercept"])

    x_std = (features - mean) / scale
    z = intercept + float(np.dot(x_std, coef))
    prob = 1.0 / (1.0 + float(np.exp(-z)))
    score = int(round(min(900.0, max(300.0, 900.0 - prob * 600.0))))
    return round(prob, 3), score


def main() -> None:
    repo_root = Path(__file__).resolve().parent.parent
    weights_path = repo_root / "ml_weights.json"
    backup_path = repo_root / "ml_weights.backup.json"
    fixtures_path = repo_root / "ml" / "parity_fixtures.json"

    if weights_path.exists() and not backup_path.exists():
        backup_path.write_text(weights_path.read_text(encoding="utf-8"), encoding="utf-8")

    df = simulate_merchant_dataset(N_MERCHANTS, RANDOM_SEED)
    X = df[FEATURE_ORDER].to_numpy(dtype=float)
    y = df["label_high_risk"].to_numpy(dtype=int)

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=RANDOM_SEED, stratify=y
    )

    scaler = StandardScaler()
    X_train_scaled = scaler.fit_transform(X_train)
    X_test_scaled = scaler.transform(X_test)

    model = LogisticRegression(random_state=RANDOM_SEED, max_iter=1000, C=1.0)
    model.fit(X_train_scaled, y_train)

    y_prob = model.predict_proba(X_test_scaled)[:, 1]
    y_pred = model.predict(X_test_scaled)
    test_auc = round(float(roc_auc_score(y_test, y_prob)), 3)
    test_acc = round(float(accuracy_score(y_test, y_pred)), 3)

    weights = {
        "featureOrder": FEATURE_ORDER,
        "scalerMean": [float(v) for v in scaler.mean_],
        "scalerScale": [float(v) for v in scaler.scale_],
        "coefficients": [float(v) for v in model.coef_[0]],
        "intercept": float(model.intercept_[0]),
        "trainedOn": (
            f"synthetic Indian MSME cashflow data ({N_MERCHANTS} samples across 7 informal archetypes, "
            "weekly/seasonal/festival dynamics, cash-heavy, single-customer, and thin-file cohorts) "
            "with rule-derived readiness labels and synthetic noise. Not validated on real loan outcomes."
        ),
        "testAUC": test_auc,
        "testAccuracy": test_acc,
    }

    weights_path.write_text(json.dumps(weights, indent=2) + "\n", encoding="utf-8")

    # Export 20 deterministic test vectors spanning diverse archetypes & edge cases
    fixture_vectors = [
        [0.45, 5.0, 0.0, 4.0],    # strong kirana
        [0.30, 10.0, 1.0, 8.0],   # steady tea stall
        [0.15, 16.0, 4.0, 22.0],  # moderate tailor
        [0.05, 28.0, 10.0, 45.0], # risky / concentrated
        [-0.10, 35.0, 18.0, 60.0],# negative savings + high risk
        [0.00, 18.0, 5.0, 15.0],  # break-even
        [0.60, 3.0, 0.0, 2.5],    # top-tier cashflow
        [0.12, 42.0, 12.0, 75.0], # B2B single-customer dominated
        [0.22, 24.0, 2.0, 10.0],  # thin-file volatile
        [0.08, 30.0, 8.0, 12.0],  # cash-heavy low digital surplus
        [0.35, 12.0, 0.0, 18.0],
        [0.20, 8.0, 3.0, 30.0],
        [0.10, 14.0, 6.0, 50.0],
        [0.50, 20.0, 1.0, 5.0],
        [0.25, 6.0, 0.0, 9.0],
        [0.02, 22.0, 15.0, 35.0],
        [0.18, 40.0, 2.0, 14.0],
        [0.40, 9.0, 0.0, 40.0],
        [0.14, 15.0, 4.0, 25.0],
        [-0.05, 12.0, 20.0, 80.0],
    ]

    fixtures = []
    for vec in fixture_vectors:
        prob, score = python_score_from_weights(np.array(vec, dtype=float), weights)
        fixtures.append(
            {
                "features": {
                    "savingsRate": vec[0],
                    "volatilityScore": vec[1],
                    "lowBalanceDays": vec[2],
                    "topCustomerConcentration": vec[3],
                },
                "expectedDefaultProbability": prob,
                "expectedCreditScore": score,
            }
        )

    fixtures_path.write_text(json.dumps(fixtures, indent=2) + "\n", encoding="utf-8")

    print(f"Trained LogisticRegression on {N_MERCHANTS} synthetic samples (seed={RANDOM_SEED})")
    print(f"Synthetic test AUC={test_auc}, synthetic test accuracy={test_acc}")
    print("Coefficients:", dict(zip(FEATURE_ORDER, weights["coefficients"])))
    print(f"Wrote {weights_path} and {fixtures_path}")


if __name__ == "__main__":
    main()
