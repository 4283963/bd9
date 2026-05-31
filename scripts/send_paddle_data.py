#!/usr/bin/env python3
import requests
import time
import random
import argparse
import json
import threading
import queue
from datetime import datetime

API_URL = "http://localhost:8080/api/paddle"
ACCIDENT_TRIGGER_URL = "http://localhost:8080/api/accident/trigger"
ACCIDENT_RESOLVE_URL = "http://localhost:8080/api/accident/resolve"


def generate_paddle_data(athlete_id="default", timestamp=None):
    base_force = random.uniform(25, 45)
    variation = random.uniform(-5, 5)

    left_force = base_force + variation + random.uniform(-2, 2)
    right_force = base_force - variation + random.uniform(-2, 2)
    frequency = random.uniform(1.5, 3.5)

    if timestamp is None:
        timestamp = int(time.time() * 1000)

    return {
        "left_force": max(0, left_force),
        "right_force": max(0, right_force),
        "frequency": frequency,
        "timestamp": timestamp,
        "athlete_id": athlete_id,
    }


def generate_turn_data(direction="left", athlete_id="default", timestamp=None):
    base_force = random.uniform(30, 50)

    if direction == "left":
        left_force = base_force * 0.3
        right_force = base_force * 1.5
    else:
        left_force = base_force * 1.5
        right_force = base_force * 0.3

    frequency = random.uniform(2, 4)

    if timestamp is None:
        timestamp = int(time.time() * 1000)

    return {
        "left_force": max(0, left_force),
        "right_force": max(0, right_force),
        "frequency": frequency,
        "timestamp": timestamp,
        "athlete_id": athlete_id,
    }


def send_data(data):
    try:
        response = requests.post(API_URL, json=data, timeout=2)
        response.raise_for_status()
        result = response.json()
        return result
    except requests.exceptions.RequestException as e:
        print(f"请求失败: {e}")
        return None


def simulate_continuous(athlete_id="default", interval=0.5, duration=None, high_freq=False):
    print(f"开始模拟运动员 {athlete_id} 划桨数据...")
    print(f"发送间隔: {interval}秒")
    if duration:
        print(f"持续时间: {duration}秒")
    if high_freq:
        print(f"⚠️  高频模式: 可能导致乱序数据用于测试防抖动!")
    print("按 Ctrl+C 停止\n")

    start_time = time.time()
    count = 0
    skipped_count = 0
    direction_counter = 0
    current_direction = "straight"
    base_timestamp = int(time.time() * 1000)

    try:
        while True:
            if duration and (time.time() - start_time) > duration:
                break

            direction_counter += 1
            if direction_counter > 30:
                direction_counter = 0
                rand = random.random()
                if rand < 0.2:
                    current_direction = "left"
                elif rand < 0.4:
                    current_direction = "right"
                else:
                    current_direction = "straight"

            if high_freq:
                base_timestamp += int(interval * 1000)
                timestamp = base_timestamp
            else:
                timestamp = int(time.time() * 1000)

            if current_direction == "left":
                data = generate_turn_data("left", athlete_id, timestamp)
            elif current_direction == "right":
                data = generate_turn_data("right", athlete_id, timestamp)
            else:
                data = generate_paddle_data(athlete_id, timestamp)

            result = send_data(data)
            count += 1

            if result:
                status = result.get("status", "unknown")
                if status == "skipped":
                    skipped_count += 1
                    reason = result.get("reason", "unknown")
                    print(
                        f"⚠️  [{datetime.now().strftime('%H:%M:%S.%f')[:-3]}] "
                        f"#{count} 跳过 ({reason}) | "
                        f"已跳过: {skipped_count}"
                    )
                elif status == "ok":
                    metric = result.get("metric", {})
                    timestamp_str = datetime.now().strftime("%H:%M:%S.%f")[:-3]
                    status_arrow = (
                        "↓↓"
                        if current_direction == "left"
                        else "↑↑"
                        if current_direction == "right"
                        else "→"
                    )
                    print(
                        f"[{timestamp_str}] #{count} {status_arrow} "
                        f"左: {data['left_force']:5.1f}N | "
                        f"右: {data['right_force']:5.1f}N | "
                        f"速: {metric.get('velocity', 0):.2f}m/s | "
                        f"序: {metric.get('sequence', 0)}"
                    )
            else:
                print(f"[{datetime.now().strftime('%H:%M:%S')}] 发送失败")

            time.sleep(interval)

    except KeyboardInterrupt:
        print(f"\n\n已停止，共发送 {count} 条数据，跳过 {skipped_count} 条")


def test_out_of_order(athlete_id="default"):
    print("🧪 乱序数据测试 - 故意发送乱序数据验证防抖动功能")
    print("=" * 60)

    base_time = int(time.time() * 1000)
    test_data = []

    for i in range(5):
        test_data.append(
            {
                "left_force": 30 + i * 5,
                "right_force": 30 + i * 5,
                "frequency": 2,
                "timestamp": base_time + i * 500,
                "athlete_id": athlete_id,
            }
        )

    send_order = [0, 2, 1, 4, 3]
    print(f"正确时间顺序: {[d['timestamp'] for d in test_data]}")
    print(f"发送顺序索引: {send_order}")
    print()

    results = []
    for idx in send_order:
        data = test_data[idx]
        print(f"发送: t={data['timestamp']} (force={data['left_force']})")
        result = send_data(data)
        status = result.get("status", "error") if result else "error"
        reason = result.get("reason", "") if result else ""
        print(f"  → {status} {reason}")
        results.append(status)
        time.sleep(0.1)

    print()
    ok_count = results.count("ok")
    skipped_count = results.count("skipped")
    print(f"结果: {ok_count} 条通过, {skipped_count} 条乱序被过滤")
    print("✅ 防抖动功能正常!" if skipped_count > 0 else "⚠️  可能存在问题")


def test_high_frequency(athlete_id="default", duration=5):
    print(f"🧪 高频发送测试 - 持续 {duration} 秒每 10ms 发送一次")
    print("=" * 60)

    send_queue = queue.Queue()
    results = []
    stop_event = threading.Event()

    def worker():
        while not stop_event.is_set() or not send_queue.empty():
            try:
                data = send_queue.get(timeout=0.1)
                result = send_data(data)
                if result:
                    results.append(result.get("status", "error"))
            except queue.Empty:
                continue

    worker_thread = threading.Thread(target=worker, daemon=True)
    worker_thread.start()

    count = 0
    start_time = time.time()
    base_timestamp = int(time.time() * 1000)

    try:
        while time.time() - start_time < duration:
            base_timestamp += 10
            data = generate_paddle_data(athlete_id, base_timestamp)
            send_queue.put(data)
            count += 1
            time.sleep(0.01)
    except KeyboardInterrupt:
        pass

    stop_event.set()
    worker_thread.join(timeout=2)

    ok_count = results.count("ok")
    skipped_count = results.count("skipped")
    print(f"\n发送总数: {count}")
    print(f"处理成功: {ok_count}")
    print(f"被跳过: {skipped_count}")
    print(f"有效率: {(ok_count / len(results) * 100):.1f}%")
    print("✅ 高频限流工作正常!" if skipped_count > 0 else "⚠️  未触发限流")


def send_single(left_force, right_force, frequency, athlete_id="default", timestamp=None):
    data = {
        "left_force": left_force,
        "right_force": right_force,
        "frequency": frequency,
        "athlete_id": athlete_id,
    }
    if timestamp is not None:
        data["timestamp"] = timestamp
    result = send_data(data)
    if result:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    return result


def test_accident_detection(athlete_id="default", duration_seconds=15):
    print("🧪 卡线事故自动检测测试")
    print("=" * 60)
    print(f"测试条件：连续 {duration_seconds} 秒桨频=0，但拉力持续偏高")
    print("预期：10秒后自动触发卡线事故报警")
    print()

    start_time = time.time()
    count = 0
    accident_triggered = False
    base_timestamp = int(time.time() * 1000)

    try:
        while time.time() - start_time < duration_seconds:
            elapsed = time.time() - start_time

            left_force = random.uniform(90, 130)
            right_force = random.uniform(85, 125)
            frequency = 0.0

            base_timestamp += 500
            data = {
                "left_force": left_force,
                "right_force": right_force,
                "frequency": frequency,
                "timestamp": base_timestamp,
                "athlete_id": athlete_id,
            }

            result = send_data(data)
            count += 1

            if result:
                accident_status = result.get("accident_status", False)
                if accident_status and not accident_triggered:
                    accident_triggered = True
                    print(f"🚨 [{elapsed:5.1f}s] #{count} 事故检测触发！")
                    print(f"   左桨: {left_force:5.1f}N | 右桨: {right_force:5.1f}N | 桨频: {frequency}Hz")
                    print(f"   ✅ 事故报警已自动触发！")
                elif not accident_triggered:
                    status = "⚠️  " if elapsed >= 10 else "⏳ "
                    print(
                        f"{status}[{elapsed:5.1f}s] #{count} "
                        f"左: {left_force:5.1f}N | 右: {right_force:5.1f}N | 桨频: {frequency}Hz"
                    )
            else:
                print(f"❌ [{elapsed:5.1f}s] 发送失败")

            time.sleep(0.5)

    except KeyboardInterrupt:
        print("\n\n测试中断")
        return

    print()
    if accident_triggered:
        print("✅ 测试通过：卡线事故检测功能正常工作！")
    else:
        print("⚠️  测试完成但未触发事故，请检查检测阈值配置")

    print("\n💡 提示：桨频恢复后事故会自动解除，或使用 --resolve-accident 手动解除")


def trigger_accident_manual(athlete_id="default"):
    print("🧪 手动触发卡线事故")
    print("=" * 60)

    try:
        response = requests.post(f"{ACCIDENT_TRIGGER_URL}/{athlete_id}", timeout=2)
        response.raise_for_status()
        result = response.json()
        print(json.dumps(result, indent=2, ensure_ascii=False))
        print("\n✅ 事故已触发，请观察前端报警效果")
    except requests.exceptions.RequestException as e:
        print(f"❌ 请求失败: {e}")


def resolve_accident_manual(athlete_id="default"):
    print("🧪 手动解除卡线事故")
    print("=" * 60)

    try:
        response = requests.post(f"{ACCIDENT_RESOLVE_URL}/{athlete_id}", timeout=2)
        response.raise_for_status()
        result = response.json()
        print(json.dumps(result, indent=2, ensure_ascii=False))
        print("\n✅ 事故已解除")
    except requests.exceptions.RequestException as e:
        print(f"❌ 请求失败: {e}")


def main():
    parser = argparse.ArgumentParser(description="皮划艇划桨数据模拟器")
    parser.add_argument("--athlete", default="default", help="运动员ID")
    parser.add_argument(
        "--interval", type=float, default=0.5, help="发送间隔（秒）"
    )
    parser.add_argument("--duration", type=float, help="持续时间（秒）")
    parser.add_argument("--single", action="store_true", help="只发送单条数据")
    parser.add_argument("--left", type=float, default=30, help="左桨力度")
    parser.add_argument("--right", type=float, default=30, help="右桨力度")
    parser.add_argument("--freq", type=float, default=2, help="桨频")
    parser.add_argument("--api", default=API_URL, help="API地址")
    parser.add_argument(
        "--test-ooo", action="store_true", help="运行乱序数据测试"
    )
    parser.add_argument(
        "--test-highfreq", action="store_true", help="运行高频发送测试"
    )
    parser.add_argument(
        "--test-accident",
        action="store_true",
        help="运行卡线事故自动检测测试",
    )
    parser.add_argument(
        "--trigger-accident",
        action="store_true",
        help="手动触发卡线事故（不依赖传感器数据）",
    )
    parser.add_argument(
        "--resolve-accident",
        action="store_true",
        help="手动解除卡线事故",
    )
    parser.add_argument(
        "--high-freq",
        action="store_true",
        help="高频模式（使用递增时间戳，用于测试乱序）",
    )

    args = parser.parse_args()

    global API_URL
    API_URL = args.api

    if args.test_ooo:
        test_out_of_order(args.athlete)
    elif args.test_highfreq:
        test_high_frequency(args.athlete, args.duration or 5)
    elif args.test_accident:
        test_accident_detection(args.athlete, args.duration or 15)
    elif args.trigger_accident:
        trigger_accident_manual(args.athlete)
    elif args.resolve_accident:
        resolve_accident_manual(args.athlete)
    elif args.single:
        send_single(args.left, args.right, args.freq, args.athlete)
    else:
        simulate_continuous(args.athlete, args.interval, args.duration, args.high_freq)


if __name__ == "__main__":
    main()
