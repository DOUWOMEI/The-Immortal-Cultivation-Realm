#pragma once
#include "CoreMinimal.h"
#include "XiuXianSpiritRoot.generated.h"

// Source/XiuXian/Data/XiuXianSpiritRoot.h (extended — links to the Spirit Root System document)
UENUM(BlueprintType)
enum class EXiuXianRootType : uint8
{
    Tian, Shuang, San, Si, Shi, HunDun, WeiHunDun, WuXingChaos, ShiXingChaos, WeiChaos
};

// FSpiritRootData extension:
//   UPROPERTY(EditAnywhere, BlueprintReadWrite) TMap<FName, int32> ElementStrengths;  // { Metal:5, Wood:5, Water:8, ... } 0-10

EXiuXianRootType Classify() const
{
    TArray<FName> Present;
    ElementStrengths.GetKeys(Present);
    if (HasAllFiveElements(Present))
    {
        int32 Hi = 0, Lo = 10;
        for (const TPair<FName, int32>& Pair : ElementStrengths)
        {
            Hi = FMath::Max(Hi, Pair.Value);
            Lo = FMath::Min(Lo, Pair.Value);
        }
        if (Lo < 2) { return EXiuXianRootType::Shi; }                                   // weak element drags it down
        if (static_cast<float>(Hi) / Lo <= 1.5f) { return EXiuXianRootType::HunDun; }   // balanced
        return EXiuXianRootType::WeiHunDun;                                             // pseudo-chaos
    }
    switch (Present.Num())
    {
        case 1: return EXiuXianRootType::Tian;
        case 2: return EXiuXianRootType::Shuang;
        case 3: return EXiuXianRootType::San;
        case 4: return EXiuXianRootType::Si;
        default: return EXiuXianRootType::Shi;
    }
}

float ProfessionAffinity(FName Prof) const
{
    const float Base = ProfessionAffinityTable[GetDominantElement()].FindRef(Prof);   // Chapter 3 table
    return Classify() == EXiuXianRootType::HunDun ? 1.1f : Base;
}

// Marrow-Cleansing Pill balances the five elements (numerical implementation of the trash-root comeback)
void ReforgeWithPill(float TargetBalance, FRandomStream& Rng)
{
    float Sum = 0.f;
    for (const TPair<FName, int32>& Pair : ElementStrengths) { Sum += Pair.Value; }
    const float Avg = Sum / 5.f;
    for (TPair<FName, int32>& Pair : ElementStrengths)
    {
        const float Value = Avg + Rng.FRandRange(-TargetBalance, TargetBalance);
        Pair.Value = FMath::Clamp(FMath::RoundToInt(Value), 1, 10);
    }
}
