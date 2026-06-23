import re


EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def is_valid_email(value: object) -> bool:
    return bool(EMAIL_RE.match(str(value).strip()))


def is_valid_phone(value: object) -> bool:
    digits = re.sub(r"\D", "", str(value))
    return 10 <= len(digits) <= 13


def is_blank(value: object) -> bool:
    return value is None or str(value).strip() == ""


def is_valid_cpf(value: object) -> bool:
    digits = re.sub(r"\D", "", str(value))
    if len(digits) != 11 or len(set(digits)) == 1:
        return False

    def digit(length: int) -> int:
        total = sum(int(digits[index]) * (length + 1 - index) for index in range(length))
        rest = (total * 10) % 11
        return 0 if rest == 10 else rest

    return digit(9) == int(digits[9]) and digit(10) == int(digits[10])


def is_valid_cnpj(value: object) -> bool:
    digits = re.sub(r"\D", "", str(value))
    if len(digits) != 14 or len(set(digits)) == 1:
        return False

    def digit(base: str, weights: list[int]) -> int:
        total = sum(int(number) * weights[index] for index, number in enumerate(base))
        rest = total % 11
        return 0 if rest < 2 else 11 - rest

    first = digit(digits[:12], [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    second = digit(digits[:13], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
    return first == int(digits[12]) and second == int(digits[13])
