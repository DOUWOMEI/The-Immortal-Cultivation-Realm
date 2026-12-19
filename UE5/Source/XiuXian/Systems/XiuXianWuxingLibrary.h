#pragma once
#include "CoreMinimal.h"

#include "Kismet/BlueprintFunctionLibrary.h"
#include "XiuXianWuxingLibrary.generated.h"
// Source/XiuXian/Systems/XiuXianWuxingLibrary.h — global utility (UBlueprintFunctionLibrary, replaces the Godot autoload Wuxing)
UENUM(BlueprintType)
enum class EXiuXianElement : uint8
{
    Metal, Wood, Water, Fire, Earth, Thunder, Ice, Wind, Star, Chaos
};

UCLASS()
class XIUXIAN_API UXiuXianWuxingLibrary : public UBlueprintFunctionLibrary
{
    GENERATED_BODY()
public:
    // Mutual generation: key generates value
    static const TMap<EXiuXianElement, EXiuXianElement>& Sheng();
    // Mutual overcoming: key overcomes value
    static const TMap<EXiuXianElement, EXiuXianElement>& Ke();

    /** 1 = generating pair, -1 = overcoming pair, 0 = neutral */
    UFUNCTION(BlueprintPure)
    static int32 Relation(EXiuXianElement A, EXiuXianElement B);

    UFUNCTION(BlueprintPure)
    static float FusionCoeff(const TArray<EXiuXianElement>& Elements);

    /** Find a mediating material to pass the combination */
    UFUNCTION(BlueprintPure)
    static EXiuXianElement MediatorFor(EXiuXianElement A, EXiuXianElement B);
};

// XiuXianWuxingLibrary.cpp (core logic)
int32 UXiuXianWuxingLibrary::Relation(EXiuXianElement A, EXiuXianElement B)
{
    if (A == EXiuXianElement::Star || A == EXiuXianElement::Chaos ||
        B == EXiuXianElement::Star || B == EXiuXianElement::Chaos)
    {
        return 1;   // all mutual generation
    }
    if (Sheng().FindRef(A) == B || Sheng().FindRef(B) == A) { return 1; }   // generation pair (direction-independent)
    if (Ke().FindRef(A) == B || Ke().FindRef(B) == A)       { return -1; }
    return 0;
}

float UXiuXianWuxingLibrary::FusionCoeff(const TArray<EXiuXianElement>& Elements)
{
    float Coeff = 1.0f;
    for (int32 i = 0; i < Elements.Num(); ++i)
    {
        for (int32 j = i + 1; j < Elements.Num(); ++j)
        {
            const int32 R = Relation(Elements[i], Elements[j]);
            if (R > 0)      { Coeff += 0.10f; }
            else if (R < 0) { Coeff -= 0.15f; }
        }
    }
    return Coeff;
}

EXiuXianElement UXiuXianWuxingLibrary::MediatorFor(EXiuXianElement A, EXiuXianElement B)
{
    for (EXiuXianElement M : { EXiuXianElement::Metal, EXiuXianElement::Wood, EXiuXianElement::Water,
                               EXiuXianElement::Fire,  EXiuXianElement::Earth, EXiuXianElement::Star })
    {
        if (Relation(A, M) > 0 && Relation(M, B) > 0) { return M; }
    }
    return EXiuXianElement::Chaos;   // fallback: Chaos is the universal mediator
}
