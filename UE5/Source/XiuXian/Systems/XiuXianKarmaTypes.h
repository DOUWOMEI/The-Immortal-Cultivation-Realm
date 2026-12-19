#pragma once
#include "CoreMinimal.h"

#include "Subsystems/GameInstanceSubsystem.h"
#include "XiuXianKarmaTypes.generated.h"
// Source/XiuXian/Systems/XiuXianKarmaTypes.h
USTRUCT(BlueprintType)
struct XIUXIAN_API FCausalEvent
{
    GENERATED_BODY()

    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Id = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Actor;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName ActionType;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) FName Target;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int32 Magnitude = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) int64 Timestamp = 0;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Witnesses;
    UPROPERTY(EditAnywhere, BlueprintReadWrite) TArray<FName> Tags;
    UPROPERTY(VisibleAnywhere, BlueprintReadOnly) bool bOpen = true;   // "open" (witnessed) / "hidden" ledger
};

// Source/XiuXian/Systems/XiuXianKarmaLedgerSubsystem.h (GameInstanceSubsystem — persists across levels)
UCLASS()
class XIUXIAN_API UXiuXianKarmaLedgerSubsystem : public UGameInstanceSubsystem
{
    GENERATED_BODY()
public:
    static UXiuXianKarmaLedgerSubsystem* Get(const UObject* WorldContextObject);

    UPROPERTY(BlueprintReadOnly) TArray<FCausalEvent> Events;
    UPROPERTY(BlueprintReadOnly) TMap<FName, float> Projections = {
        { TEXT("merit"), 0.f }, { TEXT("sin"), 0.f }, { TEXT("alignment"), 0.f },
        { TEXT("fortune"), 0.f }, { TEXT("demerit"), 0.f }, { TEXT("obsession"), 0.f } };

    void Record(FCausalEvent Event, UObject* WorldContext);
    void ApplyProjections(const FCausalEvent& E);
    void CheckImmediateRetribution(const FCausalEvent& E);    // open ledger -> law response
    void ScheduleDelayedRetribution(const FCausalEvent& E);   // hidden ledger -> tribulation/fortune/chain
    float GetTribulationKarmaCoeff() const;
    void Decay(int32 DeltaYears);

private:
    UPROPERTY() TMap<FName, float> ActionWeights;
};

// XiuXianKarmaLedgerSubsystem.cpp (core logic)
void UXiuXianKarmaLedgerSubsystem::Record(FCausalEvent Event, UObject* WorldContext)
{
    Event.bOpen = Event.Witnesses.Num() > 0;
    Events.Add(Event);
    ApplyProjections(Event);           // one record -> six projections updated in sync
    CheckImmediateRetribution(Event);  // open ledger -> law response
    ScheduleDelayedRetribution(Event); // hidden ledger -> tribulation/fortune/chain
    FCausalEventRecordedMessage Msg{ Event };
    UXiuXianEventBusSubsystem::Get(WorldContext)->Broadcast(TAG_Event_Karma_Recorded, Msg);
}

void UXiuXianKarmaLedgerSubsystem::ApplyProjections(const FCausalEvent& E)
{
    const float Weight = ActionWeights.FindRef(E.ActionType) * E.Magnitude;
    if (E.ActionType == TEXT("save_mortals"))
    {
        Projections[TEXT("merit")] += Weight;
        Projections[TEXT("fortune")] += Weight * 0.5f;
        Projections[TEXT("alignment")] += Weight;
        AdjustNpcFavor(E.Target, Weight);
    }
    else if (E.ActionType == TEXT("massacre"))
    {
        Projections[TEXT("sin")] += Weight;
        Projections[TEXT("alignment")] -= Weight;
        Projections[TEXT("demerit")] += Weight;
        Projections[TEXT("fortune")] -= Weight * 0.3f;
    }
    // ... other actions
}

float UXiuXianKarmaLedgerSubsystem::GetTribulationKarmaCoeff() const
{
    return 1.0f + Projections[TEXT("sin")] / 100.f * 0.3f
                - Projections[TEXT("merit")] / 100.f * 0.2f;
}

void UXiuXianKarmaLedgerSubsystem::Decay(int32 DeltaYears)
{
    for (FCausalEvent& E : Events)
    {
        if (!E.Tags.Contains(TEXT("eternal")))   // major karma does not decay
        {
            E.Magnitude = FMath::Max(0, E.Magnitude - FMath::FloorToInt(DeltaYears * 0.05f));
        }
    }
}
