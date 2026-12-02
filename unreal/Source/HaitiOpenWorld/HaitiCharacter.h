#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "HaitiCharacter.generated.h"

class USpringArmComponent;
class UCameraComponent;

UCLASS()
class HAITIOPENWORLD_API AHaitiCharacter : public ACharacter
{
	GENERATED_BODY()

public:
	AHaitiCharacter();

	virtual void BeginPlay() override;
	virtual void SetupPlayerInputComponent(UInputComponent* PlayerInputComponent) override;

protected:
	void MoveForward(float Value);
	void MoveRight(float Value);
	void Turn(float Value);
	void LookUp(float Value);
	void StartSprint();
	void StopSprint();
	void BuildVisibleBody();

	UPROPERTY(VisibleAnywhere, Category = "Camera")
	TObjectPtr<USpringArmComponent> CameraBoom;

	UPROPERTY(VisibleAnywhere, Category = "Camera")
	TObjectPtr<UCameraComponent> FollowCamera;

	bool bSprint = false;
};
